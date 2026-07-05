import { NextResponse } from "next/server";
import { getAccessToken } from "@/lib/auth/session";
import type { Song } from "@/lib/models/types";

/**
 * GET /api/library/yt?type=liked|history
 *
 * Uses the YouTube Data API v3 (not InnerTube) because:
 *   - InnerTube FEmusic_* browse IDs require undocumented client params that
 *     differ between clients and return 400 INVALID_ARGUMENT with OAuth tokens.
 *   - The Data API v3 is the official OAuth-authenticated API, and we already
 *     have the `https://www.googleapis.com/auth/youtube` scope from login.
 *
 * Endpoints used:
 *   Liked songs  → videos.list  myRating=like  (videoCategoryId=10 = Music)
 *   History      → Data API has no history endpoint — falls back to local only.
 */

const DATA_API_BASE = "https://www.googleapis.com/youtube/v3";

// ── Data API helpers ──────────────────────────────────────────────────────────

interface DataAPIVideoItem {
  id: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: {
      medium?: { url?: string };
      high?: { url?: string };
      maxres?: { url?: string };
    };
    categoryId?: string;
  };
  contentDetails?: {
    duration?: string; // ISO 8601, e.g. "PT3M45S"
  };
}

interface DataAPIResponse {
  items?: DataAPIVideoItem[];
  nextPageToken?: string;
  error?: { message?: string };
}

/** Convert ISO 8601 duration (PT3M45S) to M:SS string */
function parseDuration(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return undefined;
  const h = parseInt(m[1] ?? "0", 10);
  const min = parseInt(m[2] ?? "0", 10);
  const sec = parseInt(m[3] ?? "0", 10);
  const totalMin = h * 60 + min;
  return `${totalMin}:${sec.toString().padStart(2, "0")}`;
}

function videoItemToSong(item: DataAPIVideoItem): Song | null {
  if (!item.id || !item.snippet?.title) return null;
  const thumb = item.snippet.thumbnails;
  const thumbnailUrl =
    thumb?.maxres?.url ?? thumb?.high?.url ?? thumb?.medium?.url;
  return {
    id: item.id,
    videoId: item.id,
    title: item.snippet.title,
    artists: item.snippet.channelTitle
      ? [{ name: item.snippet.channelTitle.replace(/\s*-\s*Topic$/i, "").replace(/\s*-?\s*Vevo$/i, "").trim() }]
      : [],
    duration: parseDuration(item.contentDetails?.duration),
    thumbnailUrl,
    explicit: false,
    isMusicVideo: false,
  };
}

/** Fetch liked videos from YouTube Data API v3 (up to 200) */
async function fetchLikedSongs(accessToken: string): Promise<Song[]> {
  const songs: Song[] = [];
  let pageToken: string | undefined;

  // Fetch up to 4 pages × 50 = 200 liked songs
  for (let page = 0; page < 4; page++) {
    const params = new URLSearchParams({
      part: "snippet,contentDetails",
      myRating: "like",
      maxResults: "50",
      // Note: videoCategoryId filter is intentionally omitted — music videos
      // are often categorised as 24 (Entertainment) rather than 10 (Music),
      // so filtering would silently drop valid liked songs.
    });
    if (pageToken) params.set("pageToken", pageToken);

    const res = await fetch(`${DATA_API_BASE}/videos?${params}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      console.error(`[Library/YT] liked songs HTTP ${res.status}:`, (await res.text()).slice(0, 200));
      break;
    }

    const data: DataAPIResponse = await res.json();
    if (data.error) {
      console.error("[Library/YT] liked songs API error:", data.error.message);
      break;
    }

    const items = data.items ?? [];
    for (const item of items) {
      const song = videoItemToSong(item);
      if (song) songs.push(song);
    }

    console.log(`[Library/YT] liked page ${page + 1}: ${items.length} items, ${songs.length} total so far`);

    if (!data.nextPageToken || items.length === 0) break;
    pageToken = data.nextPageToken;
  }

  return songs;
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") ?? "liked";

  const accessToken = await getAccessToken();
  if (!accessToken) {
    return NextResponse.json({ songs: [], loggedIn: false });
  }

  // History is not available via the YouTube Data API — return empty so the
  // library page falls back to local playback history.
  if (type === "history") {
    return NextResponse.json({ songs: [], loggedIn: true });
  }

  try {
    const songs = await fetchLikedSongs(accessToken);
    console.log(`[Library/YT] liked songs total: ${songs.length}`);
    return NextResponse.json({ songs, loggedIn: true });
  } catch (err) {
    console.error("[Library/YT] threw:", err);
    return NextResponse.json({ songs: [], loggedIn: true, error: String(err) });
  }
}
