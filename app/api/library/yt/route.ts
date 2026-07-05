import { NextResponse } from "next/server";
import { getAccessToken } from "@/lib/auth/session";
import { parseBrowseResponse } from "@/lib/innertube";
import {
  DEFAULT_API_KEY,
  YOUTUBEI_BASE_URL,
} from "@/lib/innertube/constants";
import type { Song } from "@/lib/models/types";

/**
 * GET /api/library/yt?type=liked|history
 *
 * Fetches the signed-in user's liked songs or watch history from YouTube Music.
 * Requires a valid session cookie (set by /api/auth/poll).
 * Returns { songs: Song[], loggedIn: boolean }
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") ?? "liked";

  const accessToken = await getAccessToken();
  if (!accessToken) {
    return NextResponse.json({ songs: [], loggedIn: false });
  }

  // YouTube Music browse IDs for personal library content
  // FEmusic_liked_videos  — Liked Music playlist (all liked songs)
  // FEmusic_history       — Recently played / history
  const browseId = type === "history" ? "FEmusic_history" : "FEmusic_liked_videos";

  try {
    const body = JSON.stringify({
      context: {
        client: {
          clientName: "WEB_REMIX",
          clientVersion: "1.20260213.01.00",
          gl: "US",
          hl: "en",
        },
      },
      browseId,
    });

    const res = await fetch(
      `${YOUTUBEI_BASE_URL}/browse?key=${DEFAULT_API_KEY}&prettyPrint=false`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${accessToken}`,
          "X-YouTube-Client-Name": "67",
          "X-YouTube-Client-Version": "1.20260213.01.00",
          "Origin": "https://music.youtube.com",
          "Referer": "https://music.youtube.com/",
        },
        body,
      },
    );

    if (!res.ok) {
      const text = await res.text();
      console.error(`[Library/YT] browse ${browseId} HTTP ${res.status}:`, text.slice(0, 200));
      return NextResponse.json({ songs: [], loggedIn: true, error: `YouTube returned ${res.status}` });
    }

    const data = await res.json();

    // Check if YouTube returned an auth error inside the body
    const error = (data as { error?: { message?: string } }).error;
    if (error) {
      console.error(`[Library/YT] browse ${browseId} API error:`, error.message);
      return NextResponse.json({ songs: [], loggedIn: true, error: error.message });
    }

    const parsed = parseBrowseResponse(data);
    const songs: Song[] = parsed.songs;

    console.log(`[Library/YT] ${browseId}: ${songs.length} songs`);
    return NextResponse.json({ songs, loggedIn: true });
  } catch (err) {
    console.error(`[Library/YT] threw:`, err);
    return NextResponse.json({ songs: [], loggedIn: true, error: "Failed to fetch" });
  }
}
