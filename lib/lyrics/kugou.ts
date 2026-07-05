/**
 * KuGou Lyrics Provider
 *
 * One of the world's largest lyrics databases, widely used for Chinese and international music.
 * Mirrors moe.koiverse.archivetune.kugou.KuGou from the Android app.
 *
 * API flow (same as Android app):
 *   1. Search songs  → mobileservice.kugou.com  → get song hashes
 *   2. Search lyrics → lyrics.kugou.com/search  → get candidates (id + accesskey)
 *   3. Download      → lyrics.kugou.com/download → Base64-encoded LRC
 */

import type { LyricsProvider } from "./types";

const SEARCH_SONG_URL = "https://mobileservice.kugou.com/api/v3/search/song";
const SEARCH_LYRICS_URL = "https://lyrics.kugou.com/search";
const DOWNLOAD_LYRICS_URL = "https://lyrics.kugou.com/download";

// ── Response model types ────────────────────────────────────────────────────

interface SongInfo {
  duration: number;
  hash: string;
}

interface SongSearchData {
  info: SongInfo[];
}

interface SongSearchResponse {
  status: number;
  data: SongSearchData;
}

interface LyricsCandidate {
  id: number;
  product_from: string;
  duration: number;
  accesskey: string;
}

interface LyricsSearchResponse {
  status: number;
  candidates: LyricsCandidate[];
}

interface LyricsDownloadResponse {
  content: string; // Base64-encoded LRC
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Strip parenthesised and bracketed suffixes from a title, matching Android normalizeTitle. */
function normalizeTitle(title: string): string {
  return title
    .replace(/\(.*?\)/g, "")
    .replace(/（.*?）/g, "")
    .replace(/《.*?》/g, "")
    .replace(/<.*?>/g, "")
    .replace(/「.*?」/g, "")
    .replace(/『.*?』/g, "")
    .replace(/【.*?】/g, "")
    .trim();
}

/** Strip " feat. …" and similar suffixes, matching Android normalizeArtist. */
function normalizeArtist(artist: string): string {
  return artist.replace(/&apos;/g, "'").split(/feat\.|ft\./i)[0].trim();
}

/**
 * Remove KuGou-proprietary header/footer lines from raw LRC text.
 * The Android app's normalize() function skips lines that don't match
 * the standard LRC timestamp pattern and drops a known junk header/footer.
 */
function normalizeLrc(raw: string): string {
  const LRC_LINE_RE = /^\[(\d{1,3}):(\d{2})[.:]\d{2,3}\]/;
  const lines = raw.split("\n");
  const filtered = lines.filter((line) => {
    const trimmed = line.trim();
    if (trimmed === "") return false;
    // Keep metadata tags like [ti:], [ar:], [al:] but drop KuGou junk
    if (trimmed.startsWith("[") && !LRC_LINE_RE.test(trimmed)) {
      // Drop lines like [KuGou] or single-word bracketed strings without : 
      if (!/^\[\w+:/.test(trimmed)) return false;
    }
    return true;
  });
  return filtered.join("\n").trim();
}

// ── API calls ────────────────────────────────────────────────────────────────

async function searchSongs(
  title: string,
  artist: string,
): Promise<SongInfo[]> {
  // Android app uses "title - artist" format. When artist is empty, use title only.
  const keyword = encodeURIComponent(artist ? `${title} - ${artist}` : title);
  const url = `${SEARCH_SONG_URL}?version=9108&plat=0&pagesize=8&showtype=10&keyword=${keyword}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return [];
  const data: SongSearchResponse = await res.json();
  return data?.data?.info ?? [];
}

async function searchLyricsByHash(hash: string, duration: number): Promise<LyricsCandidate[]> {
  const url = `${SEARCH_LYRICS_URL}?ver=1&man=yes&client=pc&hash=${encodeURIComponent(hash)}&duration=${duration}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return [];
  const data: LyricsSearchResponse = await res.json();
  return data?.candidates ?? [];
}

async function searchLyricsByKeyword(
  title: string,
  artist: string,
  duration: number,
): Promise<LyricsCandidate[]> {
  const keyword = encodeURIComponent(artist ? `${title} - ${artist}` : title);
  const url = `${SEARCH_LYRICS_URL}?ver=1&man=yes&client=pc&keyword=${keyword}&duration=${duration}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return [];
  const data: LyricsSearchResponse = await res.json();
  return data?.candidates ?? [];
}

// Android app's ACCEPTED_REGEX: exactly 2-digit minutes, 2-digit seconds, 2-3 digit millis
// Mirrors: \\[(\\d\\d):(\\d\\d)\\.(\\d{2,3})\\].*
const LRC_TIMESTAMP_RE = /\[\d{2}:\d{2}\.\d{2,3}\]/;

async function downloadLyrics(
  id: number,
  accesskey: string,
): Promise<string | null> {
  const url = `${DOWNLOAD_LYRICS_URL}?ver=1&client=pc&id=${id}&accesskey=${encodeURIComponent(accesskey)}&fmt=lrc&charset=utf8`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const data: LyricsDownloadResponse = await res.json();
  if (!data?.content) return null;
  try {
    const decoded = Buffer.from(data.content, "base64").toString("utf-8");
    // Reject anything that contains no LRC timestamps — KuGou sometimes returns
    // an HTML error page or a JSON block that base64-decodes fine but isn't lyrics.
    if (!LRC_TIMESTAMP_RE.test(decoded)) return null;
    return normalizeLrc(decoded) || null;
  } catch {
    return null;
  }
}

// ── Candidate resolution (shared by both passes) ─────────────────────────────

/**
 * Given a title (and optional artist), fetch song candidates from KuGou.
 * First tries the song-search → hash → lyrics-search pipeline.
 * Falls back to direct keyword lyrics-search if the song-search yields nothing.
 */
// Duration tolerance: song-search result must be within this many seconds of our duration
const DURATION_TOLERANCE_SEC = 8; // matches Android's DURATION_TOLERANCE = 8

async function resolveCandidates(
  title: string,
  artist: string,
  duration: number,
): Promise<LyricsCandidate[]> {
  // Step 1: song search to get a hash, picking the closest-duration result
  const songs = await searchSongs(title, artist);

  if (songs.length > 0) {
    // Sort by duration closeness; KuGou duration is in milliseconds
    const sorted = songs
      .map((s) => ({ s, diff: Math.abs(s.duration / 1000 - duration) }))
      .sort((a, b) => a.diff - b.diff);

    // Only use the best match if it's within tolerance (avoids wrong-song hash)
    if (sorted[0].diff <= DURATION_TOLERANCE_SEC && sorted[0].s.hash) {
      const candidates = await searchLyricsByHash(sorted[0].s.hash, duration);
      if (candidates.length > 0) return candidates;
    }
  }

  // Step 2: keyword lyrics search fallback (also passes duration for server-side filtering)
  return searchLyricsByKeyword(title, artist, duration);
}

// ── Provider ─────────────────────────────────────────────────────────────────

export const KuGouLyricsProvider: LyricsProvider = {
  name: "Kugou",

  async getLyrics(
    title: string,
    artist: string,
    duration: number,
  ): Promise<string | null> {
    const cleanTitle = normalizeTitle(title);
    const cleanArtist = normalizeArtist(artist);

    try {
      // Pass 1: title + artist
      let candidates = await resolveCandidates(cleanTitle, cleanArtist, duration);

      // Pass 2: title only — only when artist was provided and yielded nothing,
      // meaning the artist name is likely wrong (composer/channel vs singer).
      // Still duration-gated inside resolveCandidates so we don't return a wrong song.
      if (candidates.length === 0 && cleanArtist) {
        candidates = await resolveCandidates(cleanTitle, "", duration);
      }

      if (candidates.length === 0) return null;

      const top = candidates[0];
      return await downloadLyrics(top.id, top.accesskey);
    } catch {
      return null;
    }
  },
};
