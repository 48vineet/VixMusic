/**
 * LrcLib Lyrics Provider
 *
 * Free, open-source lyrics database. No authentication required.
 * Docs: https://lrclib.net/docs
 * Mirrors moe.koiverse.archivetune.lrclib.LrcLib from the Android app.
 */

import type { LyricsProvider } from "./types";

const LRCLIB_BASE_URL = "https://lrclib.net";

// ── Response models ──────────────────────────────────────────────────────────

export interface LrcLibResult {
  id: number;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number;
  plainLyrics: string | null;
  syncedLyrics: string | null;
}

// ── API call ──────────────────────────────────────────────────────────────────

/**
 * Android app uses /api/search (not /api/get) with track_name + artist_name params.
 * Mirrors LrcLib.queryLyrics() in the compiled bytecode: uses /api/search endpoint,
 * parameters: track_name, artist_name, album_name (optional).
 * Picks the result with syncedLyrics, falling back to plainLyrics.
 * Duration-aware: among returned results, picks the one whose duration is closest to
 * our track (within 10 s tolerance) — prevents returning a cover/remix of the same title.
 */
async function searchLrcLib(
  title: string,
  artist: string | null,
  duration: number,
  album?: string,
): Promise<string | null> {
  const params = new URLSearchParams({ track_name: title });
  if (artist) params.set("artist_name", artist);
  if (album) params.set("album_name", album);

  const res = await fetch(`${LRCLIB_BASE_URL}/api/search?${params}`, {
    headers: { "User-Agent": "ArchiveTune/1.0 (https://archivetune.app)" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const results: LrcLibResult[] = await res.json();
  if (results.length === 0) return null;

  // Duration-based selection: prefer the result whose duration is closest to ours
  // and within 10 s — avoids returning a cover/remix with the same title.
  let candidates = results.filter((r) => r.syncedLyrics || r.plainLyrics);
  if (!candidates.length) return null;

  if (duration > 0) {
    const withDur = candidates.filter((r) => typeof r.duration === "number" && r.duration > 0);
    if (withDur.length) {
      withDur.sort((a, b) => Math.abs((a.duration ?? 0) - duration) - Math.abs((b.duration ?? 0) - duration));
      if (Math.abs((withDur[0].duration ?? 0) - duration) <= 10) {
        candidates = withDur;
      }
    }
  }

  const best = candidates.find((r) => r.syncedLyrics) ?? candidates[0];
  return best?.syncedLyrics ?? best?.plainLyrics ?? null;
}

/**
 * Query LrcLib with artist first; if nothing found and artist was provided,
 * retry with title-only — handles Indian/Bollywood songs where the YouTube
 * "artist" is a channel/label (T-Series) that doesn't match LrcLib metadata.
 */
async function queryLyrics(
  title: string,
  artist: string,
  duration: number,
  album?: string,
): Promise<string | null> {
  try {
    // Pass 1: with artist
    const result = await searchLrcLib(title, artist || null, duration, album);
    if (result) return result;

    // Pass 2: title-only — only when artist was provided and Pass 1 returned nothing
    if (artist) {
      return await searchLrcLib(title, null, duration, album);
    }
    return null;
  } catch {
    return null;
  }
}

// ── Provider ──────────────────────────────────────────────────────────────────

export const LrcLibLyricsProvider: LyricsProvider = {
  name: "LrcLib",

  async getLyrics(
    title: string,
    artist: string,
    duration: number,
    album?: string,
  ): Promise<string | null> {
    return queryLyrics(title, artist, duration, album);
  },
};

// ── Parsing utilities (re-exported for the UI layer) ─────────────────────────

export interface LyricLine {
  /** Start time in seconds. */
  time: number;
  text: string;
}

export function parseSyncedLyrics(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  // Support 1-3 digit minutes (handles songs > 9 min), 2-digit seconds,
  // and 2-3 digit fractional seconds (centiseconds or milliseconds).
  const regex = /\[(\d{1,3}):(\d{2})[.:](\d{2,3})\]\s*(.*)/;

  for (const line of lrc.split("\n")) {
    const match = regex.exec(line);
    if (match) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      const millis = parseInt(match[3].padEnd(3, "0"), 10);
      const time = minutes * 60 + seconds + millis / 1000;
      const text = match[4].trim();
      if (text) lines.push({ time, text });
    }
  }

  return lines;
}

export function isSyncedLyrics(lyrics: string): boolean {
  // Match any LRC timestamp: [M:SS.xx], [MM:SS.xx], [MM:SS.xxx]
  return /\[\d{1,3}:\d{2}[.:]\d{2,3}\]/.test(lyrics);
}
