import json
import unittest
from email.message import Message
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

from youtube_metadata import (
    YouTubeApiError,
    fetch_video_metadata,
    parse_video_id,
)


VIDEO_ID = "HJk9hQ5NVZ4"


class ParseVideoIdTests(unittest.TestCase):
    def test_accepts_video_id(self) -> None:
        self.assertEqual(parse_video_id(VIDEO_ID), VIDEO_ID)

    def test_accepts_supported_youtube_urls(self) -> None:
        urls = [
            f"https://www.youtube.com/watch?v={VIDEO_ID}",
            f"https://youtu.be/{VIDEO_ID}",
            f"https://youtube.com/shorts/{VIDEO_ID}",
            f"https://www.youtube.com/embed/{VIDEO_ID}",
        ]
        for url in urls:
            with self.subTest(url=url):
                self.assertEqual(parse_video_id(url), VIDEO_ID)

    def test_rejects_non_youtube_and_malformed_inputs(self) -> None:
        for value in ("not-a-video-id", "https://example.com/watch?v=" + VIDEO_ID):
            with self.subTest(value=value), self.assertRaises(ValueError):
                parse_video_id(value)


class FetchVideoMetadataTests(unittest.TestCase):
    @patch("youtube_metadata.urlopen")
    def test_returns_metadata_and_player_urls(self, mocked_urlopen: object) -> None:
        response_body = {
            "items": [
                {
                    "snippet": {"title": "Example song", "channelTitle": "Example artist"},
                    "contentDetails": {"duration": "PT3M5S"},
                }
            ]
        }
        mocked_urlopen.return_value.__enter__.return_value.read.return_value = json.dumps(
            response_body
        ).encode()

        result = fetch_video_metadata(VIDEO_ID, "test-key")

        self.assertEqual(result["title"], "Example song")
        self.assertEqual(result["channel"], "Example artist")
        self.assertEqual(result["duration"], "PT3M5S")
        self.assertEqual(result["watch_url"], f"https://www.youtube.com/watch?v={VIDEO_ID}")
        self.assertEqual(result["embed_url"], f"https://www.youtube.com/embed/{VIDEO_ID}")
        requested_url = urlsplit(mocked_urlopen.call_args.args[0])
        self.assertEqual(parse_qs(requested_url.query)["id"], [VIDEO_ID])
        self.assertEqual(parse_qs(requested_url.query)["key"], ["test-key"])

    @patch("youtube_metadata.time.sleep")
    @patch("youtube_metadata.urlopen")
    def test_retries_rate_limited_requests(
        self, mocked_urlopen: object, mocked_sleep: object
    ) -> None:
        headers = Message()
        headers["Retry-After"] = "0"
        rate_limit = HTTPError(
            "https://www.googleapis.com/youtube/v3/videos",
            429,
            "Too Many Requests",
            headers,
            None,
        )
        response_body = {
            "items": [
                {
                    "snippet": {"title": "Example song", "channelTitle": "Example artist"},
                    "contentDetails": {"duration": "PT3M5S"},
                }
            ]
        }
        mocked_urlopen.side_effect = [
            rate_limit,
            _FakeResponse(json.dumps(response_body).encode()),
        ]

        result = fetch_video_metadata(VIDEO_ID, "test-key")

        self.assertEqual(result["video_id"], VIDEO_ID)
        self.assertEqual(mocked_urlopen.call_count, 2)
        mocked_sleep.assert_called_once_with(0.0)

    @patch("youtube_metadata.urlopen")
    def test_reports_unavailable_video(self, mocked_urlopen: object) -> None:
        mocked_urlopen.return_value.__enter__.return_value.read.return_value = b'{"items":[]}'

        with self.assertRaisesRegex(YouTubeApiError, "not found or unavailable"):
            fetch_video_metadata(VIDEO_ID, "test-key")

    @patch("youtube_metadata.urlopen", side_effect=TimeoutError)
    def test_reports_timeout(self, _mocked_urlopen: object) -> None:
        with self.assertRaisesRegex(YouTubeApiError, "request timed out"):
            fetch_video_metadata(VIDEO_ID, "test-key")


class _FakeResponse:
    def __init__(self, body: bytes) -> None:
        self.body = body

    def __enter__(self) -> "_FakeResponse":
        return self

    def __exit__(self, *_: object) -> None:
        return None

    def read(self) -> bytes:
        return self.body


if __name__ == "__main__":
    unittest.main()
