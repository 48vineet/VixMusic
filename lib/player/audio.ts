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
 * Strip YouTube title noise that prevents lyrics database matching.
 *
 * Covers common Indian (Bollywood/Punjabi/etc.) and global patterns:
 *   - (Official Music Video), (Official Video), (Official Audio), (Audio), (Lyric Video), (Lyrics)
 *   - (From "Movie"), [From Movie], (OST), (Soundtrack)
 *   - | T-Series, | Tips Music, | Zee Music, | Sony Music, etc.
 *   - feat. / ft. / featuring suffixes in the title
 *   - 4K, HD, HQ quality tags
 *   - Extra whitespace
 */
function cleanLyricsTitle(title: string): string {
  let clean = title;

  // Strip pipe-separated label/channel suffixes: " | T-Series" etc.
  clean = clean.replace(/\s*\|.*$/i, "");

  // Strip common parenthesised/bracketed noise (case-insensitive)
  clean = clean.replace(
    /\s*[\(\[]\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video)?|audio|lyric(?:s)?\s*video|lyric(?:s)?|video|full\s*(?:video|song|audio)|music\s*video|hd|4k|hq|from\s+["']?[^)\]]*["']?|ost|soundtrack|feat(?:uring)?\.?[^)\]]*|ft\.?[^)\]]*)\s*[\)\]]/gi,
    ""
  );

  // Strip trailing feat./ft. that wasn't inside brackets
  clean = clean.replace(/\s+(?:feat(?:uring)?\.?|ft\.?)\s+.*/i, "");

  // Strip trailing standalone bracketed content with just year or numbers: (2024), [2024]
  clean = clean.replace(/\s*[\(\[]\s*\d{4}\s*[\)\]]/g, "");

  clean = clean.trim();
  return clean || title;
}

/**
 * Strip label/channel names that are not actual performing artists.
 * These commonly appear as the sole "artist" on Indian YouTube music.
 */
const LABEL_CHANNEL_RE = /^(?:t[-\s]?series|zee\s*music\s*(?:company)?|tips\s*(?:official|music)?|sony\s*music\s*(?:india)?|saregama\s*music|eros\s*now\s*music|speed\s*records?|desi\s*music\s*factory|white\s*hill\s*music|shemaroo\s*music|gaane\s*sune\s*ansune|yrf\s*music|dharmatic\s*entertainment|universal\s*music\s*india|jio\s*music)$/i;

function cleanArtistForLyrics(artist: string): string {
  // Split multi-artist string and drop pure label names
  const parts = artist
    .split(/,\s*/)
    .map((p) => p.trim())
    .filter((p) => p && !LABEL_CHANNEL_RE.test(p));
  return parts.join(", ");
}

/**
 * Fetch lyrics from all providers via the server-side /api/lyrics route.
 *
 * All providers (BetterLyrics, LrcLib, KuGou) run in parallel server-side,
 * which avoids:
 *   - CORS blocks on direct browser calls to external lyrics APIs
 *   - Browser stripping the User-Agent forbidden header
 *   - Cloudflare 403s that only hit datacenter/server IPs for LrcLib
 *
 * The server returns every provider result found; the client registers
 * them all in the store so the user can switch between provider pills.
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
  const cleanArtist = cleanArtistForLyrics(artist);
  console.log(`[Lyrics] Fetching for ${videoId} — "${cleanTitle}" by "${cleanArtist}" (${duration}s)`);

  const params = new URLSearchParams({
    title: cleanTitle,
    artist: cleanArtist,
    duration: String(duration),
    videoId,
  });

  fetch(`/api/lyrics?${params}`, { signal: AbortSignal.timeout(25_000) })
    .then((r) => r.json())
    .then((data: { results?: Array<{ provider: string; lyrics: string }> }) => {
      const results = data.results ?? [];
      for (const result of results) {
        usePlayerStore.getState().addLyricsResult(videoId, result);
      }
    })
    .catch(() => {/* silent */})
    .finally(() => {
      usePlayerStore.getState().setLyricsDone(videoId);
    });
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
      const clientName = payload.stream.clientName ?? "";
      let finalUrl: string;

      if (streamUrl.includes("googlevideo.com")) {
        // All googlevideo.com URLs are IP-locked to the server that fetched them.
        // They MUST be proxied — direct browser fetch will get 403 because the
        // request comes from a different IP than the Vercel function that got the URL.
        // Pass clientName so the proxy uses the correct User-Agent for each client.
        finalUrl = `/api/stream?url=${encodeURIComponent(streamUrl)}&client=${encodeURIComponent(clientName)}`;
      } else {
        // HLS manifests, Piped, Invidious — load directly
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
