import { NextResponse } from "next/server";
import { getAccessToken } from "@/lib/auth/session";
import type { Song } from "@/lib/models/types";

/**
 * GET /api/library/yt?type=liked|history
 *
 * Uses InnerTube (not the YouTube Data API v3) so no Google Cloud Console
 * setup or API key is needed. Uses the WEB_REMIX client with the user's
 * OAuth token — the same approach as the player route.
 *
 * Liked songs  → browseId "FEmusic_liked_videos"
 * History      → no InnerTube endpoint available, returns empty (local history used)
 */

const INNERTUBE_BROWSE = "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false";

const WEB_REMIX_HEADERS = {
  "Content-Type": "application/json",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "X-YouTube-Client-Name": "67",
  "X-YouTube-Client-Version": "1.20260213.01.00",
  "Origin": "https://music.youtube.com",
  "Referer": "https://music.youtube.com/",
};

function buildBrowseBody(browseId: string, continuation?: string) {
  const base: Record<string, unknown> = {
    context: {
      client: {
        clientName: "WEB_REMIX",
        clientVersion: "1.20260213.01.00",
        hl: "en",
        gl: "US",
      },
    },
  };
  if (continuation) {
    base.continuation = continuation;
  } else {
    base.browseId = browseId;
  }
  return base;
}

// ── InnerTube response parsers ────────────────────────────────────────────────

type AnyObj = Record<string, unknown>;

function getText(obj: unknown): string {
  if (!obj || typeof obj !== "object") return "";
  const o = obj as AnyObj;
  if (typeof o.simpleText === "string") return o.simpleText;
  const runs = o.runs;
  if (Array.isArray(runs)) {
    return (runs as AnyObj[]).map((r) => r.text ?? "").join("");
  }
  return "";
}

function getThumbnail(obj: unknown): string | undefined {
  if (!obj || typeof obj !== "object") return undefined;
  const o = obj as AnyObj;
  // musicThumbnailRenderer > thumbnail > thumbnails[]
  const mtr = o.musicThumbnailRenderer as AnyObj | undefined;
  const thumbs = (mtr?.thumbnail as AnyObj | undefined)?.thumbnails;
  if (Array.isArray(thumbs) && thumbs.length > 0) {
    // pick highest resolution
    return (thumbs[thumbs.length - 1] as AnyObj).url as string | undefined;
  }
  return undefined;
}

function parseMusicResponsiveListItem(renderer: AnyObj): Song | null {
  // Try all known locations where videoId can appear
  const fromPlaylistData = (renderer.playlistItemData as AnyObj | undefined)?.videoId as string | undefined;
  const fromNavEndpoint = ((renderer.navigationEndpoint as AnyObj | undefined)?.watchEndpoint as AnyObj | undefined)?.videoId as string | undefined;
  const overlay = renderer.overlay as AnyObj | undefined;
  const overlayRenderer = (overlay?.musicItemThumbnailOverlayRenderer as AnyObj | undefined)?.content as AnyObj | undefined;
  const playButton = (overlayRenderer?.musicPlayButtonRenderer as AnyObj | undefined)?.playNavigationEndpoint as AnyObj | undefined;
  const fromOverlay = (playButton?.watchEndpoint as AnyObj | undefined)?.videoId as string | undefined;
  const vid = fromPlaylistData ?? fromNavEndpoint ?? fromOverlay;
  if (!vid) return null;

  const flexColumns = renderer.flexColumns as AnyObj[] | undefined;
  const title = getText(
    (flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer as AnyObj | undefined)?.text,
  );
  if (!title) return null;

  const artistText = getText(
    (flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer as AnyObj | undefined)?.text,
  );

  const thumbnail = getThumbnail(renderer.thumbnail);

  // Duration lives in fixedColumns
  const fixedColumns = renderer.fixedColumns as AnyObj[] | undefined;
  const durationText = getText(
    (fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer as AnyObj | undefined)?.text,
  );

  return {
    id: vid,
    videoId: vid,
    title,
    artists: artistText ? [{ name: artistText.split(" • ")[0] ?? artistText }] : [],
    duration: durationText || undefined,
    thumbnailUrl: thumbnail,
    explicit: false,
    isMusicVideo: false,
  };
}

/** Walk any InnerTube browse response and extract all musicResponsiveListItemRenderer entries */
function extractSongsFromBrowse(data: AnyObj): { songs: Song[]; continuation: string | undefined } {
  const songs: Song[] = [];
  let continuation: string | undefined;

  // Handle continuation response
  const contContents = data.continuationContents as AnyObj | undefined;
  if (contContents) {
    const shelf = contContents.musicPlaylistShelfContinuation as AnyObj | undefined;
    if (shelf) {
      for (const item of (shelf.contents as AnyObj[] | undefined) ?? []) {
        const renderer = item.musicResponsiveListItemRenderer as AnyObj | undefined;
        if (renderer) {
          const song = parseMusicResponsiveListItem(renderer);
          if (song) songs.push(song);
        }
      }
      const cont = (shelf.continuations as AnyObj[] | undefined)?.[0]
        ?.nextContinuationData as AnyObj | undefined;
      continuation = cont?.continuation as string | undefined;
    }
    return { songs, continuation };
  }

  // Handle initial browse response — walk the full content tree
  const tabs = (
    (data.contents as AnyObj | undefined)
      ?.singleColumnBrowseResultsRenderer as AnyObj | undefined
  )?.tabs as AnyObj[] | undefined;

  const tabContent = (tabs?.[0]?.tabRenderer as AnyObj | undefined)
    ?.content as AnyObj | undefined;

  const sectionList = tabContent?.sectionListRenderer as AnyObj | undefined;
  const sections = (sectionList?.contents as AnyObj[] | undefined) ?? [];

  for (const section of sections) {
    const shelf =
      (section.musicShelfRenderer ?? section.musicPlaylistShelfRenderer) as AnyObj | undefined;
    if (!shelf) continue;

    for (const item of (shelf.contents as AnyObj[] | undefined) ?? []) {
      const renderer = item.musicResponsiveListItemRenderer as AnyObj | undefined;
      if (renderer) {
        const song = parseMusicResponsiveListItem(renderer);
        if (song) songs.push(song);
      }
    }

    // Continuation token for next page
    const cont = (shelf.continuations as AnyObj[] | undefined)?.[0]
      ?.nextContinuationData as AnyObj | undefined;
    if (cont?.continuation) continuation = cont.continuation as string;
  }

  return { songs, continuation };
}

/** Fetch liked songs from YouTube Music via InnerTube browse (up to 5 pages × ~25 = ~125 songs) */
async function fetchLikedSongsInnerTube(accessToken: string): Promise<Song[]> {
  const allSongs: Song[] = [];
  let continuation: string | undefined;
  const MAX_PAGES = 5;

  for (let page = 0; page < MAX_PAGES; page++) {
    const body = buildBrowseBody("FEmusic_liked_videos", continuation);
    const res = await fetch(INNERTUBE_BROWSE, {
      method: "POST",
      headers: {
        ...WEB_REMIX_HEADERS,
        Authorization: `Bearer ${accessToken}`,
        "X-Goog-AuthUser": "0",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      console.error(`[Library/YT] InnerTube browse ${res.status} on page ${page + 1}`);
      break;
    }

    const data = await res.json() as AnyObj;
    const { songs, continuation: nextCont } = extractSongsFromBrowse(data);

    allSongs.push(...songs);
    console.log(`[Library/YT] liked page ${page + 1}: ${songs.length} songs (total ${allSongs.length})`);

    if (!nextCont || songs.length === 0) break;
    continuation = nextCont;
  }

  return allSongs;
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") ?? "liked";

  const accessToken = await getAccessToken();
  if (!accessToken) {
    return NextResponse.json({ songs: [], loggedIn: false });
  }

  // History is not available via InnerTube without scraping — fall back to local.
  if (type === "history") {
    return NextResponse.json({ songs: [], loggedIn: true });
  }

  try {
    const songs = await fetchLikedSongsInnerTube(accessToken);
    console.log(`[Library/YT] liked songs total: ${songs.length}`);
    return NextResponse.json({ songs, loggedIn: true });
  } catch (err) {
    console.error("[Library/YT] threw:", err);
    return NextResponse.json({ songs: [], loggedIn: true, error: String(err) });
  }
}
