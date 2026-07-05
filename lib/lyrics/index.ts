/**
 * Lyrics subsystem entry-point.
 *
 * Mirrors the LyricsHelper class from the Android app.
 * Priority order (same default order as LyricsHelper.baseProviders):
 *   1. BetterLyrics  — Apple Music TTML quality, word-level sync
 *   2. LrcLib        — large open-source database, good LRC coverage
 *   3. KuGou         — world-class coverage, especially CJK music
 *
 * The orchestrator runs BetterLyrics first; if it returns null it fires
 * LrcLib and KuGou in parallel and returns the first meaningful result —
 * the same strategy as fetchFirstMeaningfulLyrics() in the Android app.
 */

export { BetterLyricsProvider } from "./betterlyrics";
export { LrcLibLyricsProvider } from "./lrclib";
export { KuGouLyricsProvider } from "./kugou";
export { parseSyncedLyrics, isSyncedLyrics } from "./lrclib";
export type { LyricLine, LrcLibResult } from "./lrclib";
export type { LyricsProvider, LyricsResult } from "./types";

import { BetterLyricsProvider } from "./betterlyrics";
import { LrcLibLyricsProvider } from "./lrclib";
import { KuGouLyricsProvider } from "./kugou";
import type { LyricsProvider, LyricsResult } from "./types";

/**
 * Priority-ordered list of providers.
 * The first provider is tried exclusively first (preferred provider);
 * the rest are raced in parallel, mirroring fetchFirstMeaningfulLyrics().
 */
const PROVIDERS: LyricsProvider[] = [
  BetterLyricsProvider,
  LrcLibLyricsProvider,
  KuGouLyricsProvider,
];

function hasMeaningfulContent(lyrics: string | null): lyrics is string {
  if (!lyrics) return false;
  const stripped = lyrics.replace(/\[.*?\]/g, "").replace(/\s+/g, "");
  return stripped.length > 0;
}

/**
 * Race a list of providers and return the first non-null result.
 * Mirrors LyricsHelper.fetchFirstMeaningfulLyrics().
 */
async function raceProviders(
  providers: LyricsProvider[],
  title: string,
  artist: string,
  duration: number,
  album?: string,
  videoId?: string,
): Promise<LyricsResult | null> {
  if (providers.length === 0) return null;

  return new Promise((resolve) => {
    let settled = false;
    let pending = providers.length;

    for (const provider of providers) {
      provider
        .getLyrics(title, artist, duration, album, videoId)
        .then((lyrics) => {
          if (!settled && hasMeaningfulContent(lyrics)) {
            settled = true;
            resolve({ providerName: provider.name, lyrics });
          }
        })
        .catch(() => {/* ignore */})
        .finally(() => {
          pending--;
          if (pending === 0 && !settled) resolve(null);
        });
    }
  });
}

/**
 * Fetch lyrics using all three providers with the same priority logic as
 * LyricsHelper.getLyrics() in the Android app.
 *
 * @param title    Track title
 * @param artist   Artist name(s)
 * @param duration Track duration in seconds
 * @param album    Album name (optional, improves LrcLib matching)
 * @param videoId  YouTube video ID (optional, for future use)
 * @returns        LyricsResult with provider name and raw lyrics string, or null
 */
export async function getLyrics(
  title: string,
  artist: string,
  duration: number,
  album?: string,
  videoId?: string,
): Promise<LyricsResult | null> {
  // Try the preferred provider (BetterLyrics) first, exclusively
  const preferred = PROVIDERS[0];
  const preferredResult = await preferred
    .getLyrics(title, artist, duration, album, videoId)
    .catch(() => null);

  if (hasMeaningfulContent(preferredResult)) {
    return { providerName: preferred.name, lyrics: preferredResult };
  }

  // Race the remaining providers
  return raceProviders(PROVIDERS.slice(1), title, artist, duration, album, videoId);
}
