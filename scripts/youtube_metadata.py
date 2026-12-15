#!/usr/bin/env python3
"""Look up public YouTube video metadata using the official Data API v3."""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import urlopen

API_ENDPOINT = "https://www.googleapis.com/youtube/v3/videos"
VIDEO_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{11}$")
RETRYABLE_STATUSES = {429, 500, 502, 503, 504}
RETRYABLE_REASONS = {"rateLimitExceeded", "userRateLimitExceeded"}
MAX_ATTEMPTS = 3


class YouTubeApiError(Exception):
    """Raised when the YouTube Data API request fails."""


def parse_video_id(value: str) -> str:
    """Accept an 11-character video ID or a standard YouTube video URL."""
    candidate = value.strip()
    if VIDEO_ID_PATTERN.fullmatch(candidate):
        return candidate

    parsed = urlsplit(candidate)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("Provide an 11-character YouTube video ID or an HTTP(S) YouTube URL.")

    hostname = parsed.hostname.lower()
    if hostname == "youtu.be":
        video_id = parsed.path.strip("/").split("/", 1)[0]
    elif hostname == "youtube.com" or hostname.endswith(".youtube.com"):
        query_id = parse_qs(parsed.query).get("v", [])
        if query_id:
            video_id = query_id[0]
        else:
            segments = [segment for segment in parsed.path.split("/") if segment]
            if len(segments) >= 2 and segments[0] in {"embed", "shorts", "live"}:
                video_id = segments[1]
            else:
                raise ValueError("The YouTube URL does not contain a video ID.")
    else:
        raise ValueError("The URL host must be youtube.com or youtu.be.")

    if not VIDEO_ID_PATTERN.fullmatch(video_id):
        raise ValueError("The YouTube URL contains an invalid video ID.")
    return video_id


def _api_error_details(body: bytes) -> tuple[str | None, str]:
    try:
        payload = json.loads(body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None, "The API returned an unreadable error response."

    error = payload.get("error", {})
    message = error.get("message", "The API request failed.")
    reasons = [
        item.get("reason")
        for item in error.get("errors", [])
        if isinstance(item, dict) and isinstance(item.get("reason"), str)
    ]
    return (reasons[0] if reasons else None), str(message)


def _retry_delay(error: HTTPError, attempt: int) -> float:
    retry_after = error.headers.get("Retry-After")
    if retry_after:
        try:
            return max(0.0, float(retry_after))
        except ValueError:
            pass
    return min(2**attempt, 8)


def fetch_video_metadata(video_id: str, api_key: str) -> dict[str, str]:
    """Fetch metadata and canonical player URLs through YouTube Data API v3."""
    if not VIDEO_ID_PATTERN.fullmatch(video_id):
        raise ValueError("Invalid YouTube video ID.")

    query = urlencode(
        {
            "part": "snippet,contentDetails",
            "id": video_id,
            "key": api_key,
        }
    )
    request_url = f"{API_ENDPOINT}?{query}"

    for attempt in range(MAX_ATTEMPTS):
        try:
            with urlopen(request_url, timeout=15) as response:
                payload: Any = json.loads(response.read())
            break
        except HTTPError as error:
            body = error.read()
            reason, message = _api_error_details(body)
            retryable = error.code in RETRYABLE_STATUSES or reason in RETRYABLE_REASONS
            if retryable and attempt < MAX_ATTEMPTS - 1:
                time.sleep(_retry_delay(error, attempt))
                continue
            raise YouTubeApiError(f"YouTube API error ({error.code}): {message}") from error
        except URLError as error:
            raise YouTubeApiError(f"Could not reach the YouTube API: {error.reason}") from error
        except TimeoutError as error:
            raise YouTubeApiError("The YouTube API request timed out.") from error
        except OSError as error:
            raise YouTubeApiError(f"YouTube API request failed: {error}") from error
        except (json.JSONDecodeError, UnicodeDecodeError) as error:
            raise YouTubeApiError("The YouTube API returned invalid JSON.") from error
    else:
        raise YouTubeApiError("YouTube API request failed after retries.")

    items = payload.get("items", [])
    if not items:
        raise YouTubeApiError("Video not found or unavailable through the YouTube Data API.")

    item = items[0]
    snippet = item.get("snippet", {})
    content_details = item.get("contentDetails", {})
    return {
        "video_id": video_id,
        "title": str(snippet.get("title", "")),
        "channel": str(snippet.get("channelTitle", "")),
        "duration": str(content_details.get("duration", "")),
        "watch_url": f"https://www.youtube.com/watch?v={video_id}",
        "embed_url": f"https://www.youtube.com/embed/{video_id}",
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Fetch YouTube video metadata and official player URLs."
    )
    parser.add_argument("video", help="YouTube video ID or video URL")
    args = parser.parse_args(argv)

    try:
        video_id = parse_video_id(args.video)
        api_key = os.environ.get("YOUTUBE_API_KEY", "").strip()
        if not api_key:
            raise YouTubeApiError("Set the YOUTUBE_API_KEY environment variable.")
        result = fetch_video_metadata(video_id, api_key)
    except (ValueError, YouTubeApiError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1

    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
