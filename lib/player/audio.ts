"use client";

import { useEffect, useRef, useState, useCallback } from "react";

import type { ParsedPlayerResponse } from "@/lib/innertube/types";
import { addToHistory } from "@/lib/storage";

import { updateMediaSession } from "@/lib/player/media-session";
import { usePlayerStore } from "@/lib/player/store";

// ── Lyrics fetch (module-level, survives component remounts) ─────────────────
// Keyed by videoId so we never fetch the same song twice in a session.
// Call resetLyricsForTrack(videoId) to force a re-fetch (e.g. refresh button).
const _lyricsFetchedIds = new Set<string>();

/** Remove a videoId from the fetched-IDs guard so the next call re-fetches all providers. */
export function resetLyricsForTrack(videoId: string) {
  _lyricsFetchedIds.delete(videoId);
}

/**
 * Strip (From "Movie") / [From Movie] parentheticals that lyrics DBs won't match.
 */
function cleanLyricsTitle(title: string): string {
  return title.replace(/\s*[\(\[]\s*[Ff]rom\s+["']?[^)\]]*["']?\s*[\)\]]/g, "").trim() || title;
}

/**
 * Fetch from BetterLyrics directly from the browser (residential IP bypasses
 * the API-key requirement for cached songs and avoids server-side blocks).
 *
 * Only uses title+artist — BetterLyrics matches against Apple Music's catalogue
 * so it needs both to identify the right track. A title-only search would return
 * an arbitrary song with a matching name and no way to filter by duration.
 */
async function fetchBetterLyrics(title: string, artist: string, duration: number): Promise<{ lyrics: string; provider: string } | null> {
  if (!title || !artist) return null;
  const params = new URLSearchParams({ s: title, a: artist, d: String(duration) });
  try {
    const r = await fetch(`https://lyrics-api.boidu.dev/getLyrics?${params}`, {
      headers: { "User-Agent": "ArchiveTune/1.0" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) return null;
    const data = await r.json();
    const ttml: string = (data.ttml ?? data.lyrics ?? "").trim();
    return ttml ? { lyrics: ttml, provider: "BetterLyrics" } : null;
  } catch { return null; }
}

/**
 * Fetch from LrcLib directly from the browser (server IP is Cloudflare-blocked 403).
 * Android app uses /api/search with track_name + artist_name (not /api/get).
 *
 * Duration-aware: among returned results, picks the one whose duration is
 * closest to our track (within 10s tolerance) to avoid getting a cover/remix
 * with the same title. Falls back to title-only if title+artist gives nothing.
 */
async function fetchLrcLib(title: string, artist: string, duration: number): Promise<{ lyrics: string; provider: string } | null> {
  const UA = "ArchiveTune v0.1.0 (https://archivetune.app)";
  const hdrs = { "User-Agent": UA, "Lrclib-Client": UA };

  interface LrcTrack {
    duration?: number;
    syncedLyrics?: string | null;
    plainLyrics?: string | null;
  }

  const trySearch = async (params: URLSearchParams): Promise<string | null> => {
    try {
      const r = await fetch(`https://lrclib.net/api/search?${params}`, { headers: hdrs, signal: AbortSignal.timeout(8_000) });
      if (!r.ok) return null;
      const results: LrcTrack[] = await r.json();
      if (!results.length) return null;

      // If we have a duration, prefer the result whose duration is closest
      // and within 10 seconds — avoids picking a cover with the same title.
      let candidates = results.filter((t) => t.syncedLyrics || t.plainLyrics);
      if (!candidates.length) return null;

      if (duration > 0) {
        const withDuration = candidates.filter((t) => typeof t.duration === "number");
        if (withDuration.length) {
          // Sort by absolute duration difference
          withDuration.sort((a, b) => Math.abs((a.duration ?? 0) - duration) - Math.abs((b.duration ?? 0) - duration));
          // Accept if closest is within 10s; otherwise fall through to first candidate
          if (Math.abs((withDuration[0].duration ?? 0) - duration) <= 10) {
            candidates = withDuration;
          }
        }
      }

      const best = candidates.find((t) => t.syncedLyrics) ?? candidates[0];
      return best?.syncedLyrics ?? best?.plainLyrics ?? null;
    } catch { return null; }
  };

  // 1. Title + artist (most accurate)
  const withArtist = await trySearch(new URLSearchParams({ track_name: title, artist_name: artist }));
  if (withArtist) return { lyrics: withArtist, provider: "LrcLib" };

  // 2. Title only, but still duration-filtered (avoids wrong song)
  if (duration > 0) {
    const titleOnly = await trySearch(new URLSearchParams({ track_name: title }));
    if (titleOnly) return { lyrics: titleOnly, provider: "LrcLib" };
  }

  return null;
}

/**
 * Fetch from all three providers and collect every result.
 *
 * Two-tier strategy (mirrors Android LyricsHelper priority):
 *   Tier 1 — fast, client-side: BetterLyrics + LrcLib (run in parallel)
 *   Tier 2 — slow, server-side: KuGou (runs independently in background)
 *
 * The loading spinner is cleared as soon as Tier 1 settles, so the user
 * sees lyrics (or "not found") quickly. KuGou keeps running in the
 * background; when it finishes it adds its pill to the provider picker
 * without re-triggering the spinner.
 */
function fetchLyricsForTrack(
  videoId: string,
  title: string,
  artist: string,
  duration: number,
) {
  if (_lyricsFetchedIds.has(videoId)) return;
  _lyricsFetchedIds.add(videoId);

  const store = usePlayerStore.getState();
  store.setLyricsLoading(videoId);

  const cleanTitle = cleanLyricsTitle(title);
  console.log(`[Lyrics] Fetching for ${videoId} — "${cleanTitle}" by "${artist}" (${duration}s)`);

  // Track all three providers together so loading stays true until every one settles.
  // This prevents "No lyrics found" from flashing before KuGou (the slowest) has replied.
  let pending = 3;
  function onProviderDone() {
    pending--;
    if (pending === 0) {
      usePlayerStore.getState().setLyricsDone(videoId);
    }
  }

  // ── Tier 1: BetterLyrics + LrcLib (client-side, fast) ───────────────────
  fetchBetterLyrics(cleanTitle, artist, duration)
    .then((result) => {
      if (result) {
        console.log(`[Lyrics] ${result.provider} returned for ${videoId}`);
        usePlayerStore.getState().addLyricsResult(videoId, result);
      }
    })
    .catch(() => {/* silent */})
    .finally(onProviderDone);

  fetchLrcLib(cleanTitle, artist, duration)
    .then((result) => {
      if (result) {
        console.log(`[Lyrics] ${result.provider} returned for ${videoId}`);
        usePlayerStore.getState().addLyricsResult(videoId, result);
      }
    })
    .catch(() => {/* silent */})
    .finally(onProviderDone);

  // ── Tier 2: KuGou (server-side, may be slow) ────────────────────────────
  // 20 s cap so it doesn't hang forever.
  const kugouParams = new URLSearchParams({ title: cleanTitle, artist, duration: String(duration), videoId });
  fetch(`/api/lyrics?${kugouParams}`, { signal: AbortSignal.timeout(20_000) })
    .then((r) => r.json())
    .then((data: { lyrics: string | null; provider: string | null }) => {
      if (data.lyrics) {
        console.log(`[Lyrics] KuGou returned for ${videoId}`);
        usePlayerStore.getState().addLyricsResult(videoId, {
          lyrics: data.lyrics,
          provider: data.provider ?? "KuGou",
        });
      }
    })
    .catch(() => {/* silent */})
    .finally(onProviderDone);
}

/**
 * Exported so LyricsPanel's refresh button can force a full re-fetch.
 * Clears the fetched-IDs guard and re-runs all providers.
 */
export function refetchLyricsForTrack(
  videoId: string,
  title: string,
  artist: string,
  duration: number,
) {
  resetLyricsForTrack(videoId);
  fetchLyricsForTrack(videoId, title, artist, duration);
}

// ── Module-level singleton Audio element ────────────────────────────────────
// A single HTMLAudioElement shared across all hook invocations so there is
// never more than one playing at the same time, regardless of how many
// components call useAudioPlayer().

let _audio: HTMLAudioElement | null = null;

function getAudio(): HTMLAudioElement {
  if (!_audio && typeof window !== "undefined") {
    _audio = new Audio();
    _audio.preload = "auto";
  }
  // Caller must guard against null on SSR
  return _audio!;
}

// Shared state subscriptions — stored outside React so every hook instance
// reads from the same source without duplicating event listeners.

type TimeListener = (time: number) => void;
type DurationListener = (dur: number) => void;

const timeListeners = new Set<TimeListener>();
const durationListeners = new Set<DurationListener>();
let _listenersAttached = false;

function attachAudioListeners() {
  if (_listenersAttached || typeof window === "undefined") return;
  _listenersAttached = true;

  const audio = getAudio();

  audio.addEventListener("timeupdate", () => {
    const t = audio.currentTime ?? 0;
    for (const l of timeListeners) l(t);
  });

  audio.addEventListener("loadedmetadata", () => {
    const d = audio.duration ?? 0;
    for (const l of durationListeners) l(d);
  });

  audio.addEventListener("ended", () => {
    usePlayerStore.getState().next();
  });

  audio.addEventListener("error", () => {
    const mediaError = audio.error;
    console.error("[ArchiveTune] Audio error:", mediaError?.code, mediaError?.message);
  });
}

// ── Hook ────────────────────────────────────────────────────────────────────

export function useAudioPlayer() {
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const volume = usePlayerStore((state) => state.volume);
  const isMuted = usePlayerStore((state) => state.isMuted);
  const next = usePlayerStore((state) => state.next);
  const play = usePlayerStore((state) => state.play);
  const pause = usePlayerStore((state) => state.pause);
  const previous = usePlayerStore((state) => state.previous);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // currentTrack ref so the loadTrack callback can skip re-loading the same track
  const currentTrackRef = useRef("");

  // Attach singleton audio listeners once per page load
  useEffect(() => {
    attachAudioListeners();

    const onTime: TimeListener = (t) => setCurrentTime(t);
    const onDur: DurationListener = (d) => setDuration(d);

    timeListeners.add(onTime);
    durationListeners.add(onDur);

    return () => {
      timeListeners.delete(onTime);
      durationListeners.delete(onDur);
    };
  }, []);

  // Load track when currentTrack changes
  const loadTrack = useCallback(async (videoId: string) => {
    const audio = getAudio();
    if (!audio) return;
    setError(null);

    console.log("[ArchiveTune] Loading track:", videoId);

    try {
      const response = await fetch(`/api/innertube/player?videoId=${encodeURIComponent(videoId)}`);
      const payload = (await response.json()) as ParsedPlayerResponse;

      console.log("[ArchiveTune] Player response:", {
        hasStream: !!payload.stream,
        streamUrl: payload.stream?.url?.substring(0, 80),
        mimeType: payload.stream?.mimeType,
        playabilityStatus: payload.playabilityStatus,
        song: payload.song?.title,
      });

      // Enrich the current track in the store with the full metadata returned by
      // the player endpoint (title, artists, duration in seconds, thumbnailUrl).
      // Cards parsed from browse/search often have duration=undefined; videoDetails
      // always has lengthSeconds.
      if (payload.song) {
        const store = usePlayerStore.getState();
        if (store.currentTrack?.videoId === payload.song.videoId) {
          store.enrichCurrentTrack(payload.song);

          // Kick off lyrics fetch now that we have clean title, artist, duration
          // from videoDetails. Strip "- Topic" channel suffix before querying.
          const song = payload.song;
          const artistName = (song.artists ?? [])
            .map((a) => a.name.replace(/\s*-\s*Topic$/i, "").replace(/\s*-?\s*Vevo$/i, "").trim())
            .filter(Boolean)
            .join(", ");
          const durationSec = song.duration ? parseInt(song.duration, 10) : 0;
          if (song.title) {
            fetchLyricsForTrack(videoId, song.title, artistName, durationSec);
          }
        }
      }

      if (!payload.stream?.url) {
        const msg = `No stream URL returned. Status: ${payload.playabilityStatus ?? "unknown"}`;
        console.error("[ArchiveTune]", msg);
        setError(msg);
        return;
      }

      // Determine streaming strategy based on client that generated the URL
      const streamUrl = payload.stream.url;
      const clientName = payload.stream.clientName;
      let finalUrl: string;

      if (clientName === "ANDROID_VR") {
        // ANDROID_VR URLs work with any UA — load directly from browser (no CORS issue for <audio>)
        finalUrl = streamUrl;
      } else if (streamUrl.includes("googlevideo.com")) {
        // IOS and other client URLs need proxy (require specific UA/range handling)
        finalUrl = `/api/stream?url=${encodeURIComponent(streamUrl)}`;
      } else {
        // Non-YouTube URLs (Piped/Invidious) — load directly
        finalUrl = streamUrl;
      }

      console.log(`[ArchiveTune] Playing via ${finalUrl.startsWith("/api") ? "proxy" : "direct"} (${clientName}): ${streamUrl.substring(0, 60)}...`);

      audio.src = finalUrl;
      audio.load();

      try {
        await audio.play();
        usePlayerStore.getState().play();
      } catch (playError) {
        console.error("[ArchiveTune] Play failed:", playError);
        setError("Click play to start (autoplay blocked by browser)");
      }
    } catch (fetchError) {
      console.error("[ArchiveTune] Fetch failed:", fetchError);
      setError(`Failed to load track: ${fetchError}`);
    }
  }, []);

  // When currentTrack changes, load new track
  useEffect(() => {
    if (!currentTrack?.videoId) return;
    if (currentTrackRef.current === currentTrack.videoId) return;
    currentTrackRef.current = currentTrack.videoId;

    void loadTrack(currentTrack.videoId);

    addToHistory(currentTrack);

    updateMediaSession(currentTrack, {
      onPlay: () => {
        void getAudio()?.play();
        play();
      },
      onPause: () => {
        getAudio()?.pause();
        pause();
      },
      onNext: next,
      onPrevious: previous,
    });
  }, [currentTrack, loadTrack, next, pause, play, previous]);

  // Volume / mute changes
  useEffect(() => {
    const audio = getAudio();
    if (!audio) return;
    audio.volume = volume;
    audio.muted = isMuted;
  }, [volume, isMuted]);

  // Play/pause toggle (without reloading track)
  useEffect(() => {
    const audio = getAudio();
    if (!audio?.src) return;

    if (isPlaying) {
      void audio.play().catch(() => {
        // Silent catch — might fail if no src yet
      });
    } else {
      audio.pause();
    }
  }, [isPlaying]);

  const seek = useCallback((time: number) => {
    const audio = getAudio();
    if (audio) {
      audio.currentTime = time;
      setCurrentTime(time);
    }
  }, []);

  return { currentTime, duration, error, seek };
}
