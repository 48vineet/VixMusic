/**
 * BetterLyrics Provider
 *
 * Fetches Apple Music-quality synced TTML lyrics via the BetterLyrics API (lyrics-api.boidu.dev).
 * Mirrors moe.koiverse.archivetune.betterlyrics.BetterLyrics from the Android app.
 *
 * API: GET https://lyrics-api.boidu.dev/getLyrics?s={title}&a={artist}&al={album}&d={duration}
 * Response JSON fields extracted from compiled bytecode:
 *   { ttml: string, lyrics: string, provider: string }
 */

import type { LyricsProvider } from "./types";

const API_BASE_URL = "https://lyrics-api.boidu.dev";
const GET_LYRICS_PATH = "/getLyrics";

// ── Response model ───────────────────────────────────────────────────────────

interface TTMLResponse {
  /** Full TTML XML string (Apple Music-style synced lyrics). */
  ttml?: string;
  /**
   * Alias field — the compiled serializer also looks for "lyrics".
   * @JsonNames(["ttml", "lyrics"])
   */
  lyrics?: string;
  provider?: string;
}

// ── Provider ─────────────────────────────────────────────────────────────────

export const BetterLyricsProvider: LyricsProvider = {
  name: "BetterLyrics",

  async getLyrics(
    title: string,
    artist: string,
    duration: number,
    album?: string,
  ): Promise<string | null> {
    if (!title || !artist) return null;

    const params = new URLSearchParams({
      s: title.trim(),
      a: artist.trim(),
      d: String(duration),
    });
    if (album) params.set("al", album.trim());

    const url = `${API_BASE_URL}${GET_LYRICS_PATH}?${params}`;

    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "ArchiveTune Web/0.1.0 (https://github.com/ArchiveTuneApp)",
        },
        signal: AbortSignal.timeout(10_000),
      });

      if (!res.ok) return null;

      const data: TTMLResponse = await res.json();

      // The Android app reads `ttml` (with @JsonNames fallback to "lyrics")
      const ttml = (data.ttml ?? data.lyrics ?? "").trim();
      if (!ttml) return null;

      return ttml;
    } catch {
      return null;
    }
  },
};
