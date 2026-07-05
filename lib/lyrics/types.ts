/**
 * Shared types for the lyrics subsystem.
 * Mirrors the LyricsProvider interface and LyricsEntry data class from the Android app.
 */

/** A single timed lyric line (seconds-based, mirrors LyricsEntry). */
export interface LyricLine {
  /** Start time in seconds. */
  time: number;
  text: string;
}

/**
 * Common interface every lyrics provider must implement.
 * Mirrors moe.rukamori.archivetune.lyrics.LyricsProvider.
 */
export interface LyricsProvider {
  readonly name: string;
  getLyrics(
    title: string,
    artist: string,
    duration: number,
    album?: string,
    videoId?: string,
  ): Promise<string | null>;
}

/** Result returned by the orchestrator, includes which provider succeeded. */
export interface LyricsResult {
  providerName: string;
  /** Raw lyrics string — may be LRC, TTML, or plain text. */
  lyrics: string;
}
