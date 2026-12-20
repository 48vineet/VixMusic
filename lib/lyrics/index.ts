/** Client-safe lyrics helpers. Provider lookups run in app/api/lyrics/route.ts. */
export { parseSyncedLyrics, isSyncedLyrics } from "./lrclib";
export type { LyricLine } from "./lrclib";
