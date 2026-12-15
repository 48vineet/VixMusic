"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  YTPlayerState,
  type YTPlayerInstance,
} from "@/components/player/youtube-iframe-player";
import type { ParsedPlayerResponse } from "@/lib/innertube/types";
import { updateMediaSession } from "@/lib/player/media-session";
import { usePlayerStore } from "@/lib/player/store";
import { addToHistory } from "@/lib/storage";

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
 */
function cleanLyricsTitle(title: string): string {
  let clean = title;

  // Strip pipe-separated label/channel suffixes: " | T-Series" etc.
  clean = clean.replace(/\s*\|.*$/i, "");

  // Strip common parenthesised/bracketed noise (case-insensitive)
  clean = clean.replace(
    /\s*[\(\[]\s*(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video)?|audio|lyric(?:s)?\s*video|lyric(?:s)?|video|full\s*(?:video|song|audio)|music\s*video|hd|4k|hq|from\s+["']?[^)\]]*["']?|ost|soundtrack|feat(?:uring)?\.?[^)\]]*|ft\.?[^)\]]*)\s*[\)\]]/gi,
    "",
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
const LABEL_CHANNEL_RE =
  /^(?:t[-\s]?series|zee\s*music\s*(?:company)?|tips\s*(?:official|music)?|sony\s*music\s*(?:india)?|saregama\s*music|eros\s*now\s*music|speed\s*records?|desi\s*music\s*factory|white\s*hill\s*music|shemaroo\s*music|gaane\s*sune\s*ansune|yrf\s*music|dharmatic\s*entertainment|universal\s*music\s*india|jio\s*music)$/i;

function cleanArtistForLyrics(artist: string): string {
  const parts = artist
    .split(/,\s*/)
    .map((p) => p.trim())
    .filter((p) => p && !LABEL_CHANNEL_RE.test(p));
  return parts.join(", ");
}

/**
 * Fetch lyrics from all providers via the server-side /api/lyrics route.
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
  console.log(
    `[Lyrics] Fetching for ${videoId} — "${cleanTitle}" by "${cleanArtist}" (${duration}s)`,
  );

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
    .catch(() => {
      /* silent */
    })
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

// ── Module-level singleton YT.Player reference & event bridge ───────────────

let _ytPlayer: YTPlayerInstance | null = null;
let _ytPlayerReady = false;

type TimeListener = (time: number) => void;
type DurationListener = (dur: number) => void;
type ErrorListener = (err: string | null) => void;

const timeListeners = new Set<TimeListener>();
const durationListeners = new Set<DurationListener>();
const errorListeners = new Set<ErrorListener>();

let _lastError: string | null = null;
let _pollTimer: number | null = null;

function broadcastTime(t: number) {
  for (const l of timeListeners) l(t);
}

function broadcastDuration(d: number) {
  for (const l of durationListeners) l(d);
}

function broadcastError(err: string | null) {
  _lastError = err;
  for (const l of errorListeners) l(err);
}

function startTimePoller() {
  if (typeof window === "undefined" || _pollTimer !== null) return;
  _pollTimer = window.setInterval(() => {
    if (!_ytPlayer || !_ytPlayerReady) return;
    try {
      const t = _ytPlayer.getCurrentTime();
      if (typeof t === "number" && isFinite(t)) {
        broadcastTime(t);
      }
      const d = _ytPlayer.getDuration();
      if (typeof d === "number" && isFinite(d) && d > 0) {
        broadcastDuration(d);
      }
    } catch {
      // Ignore transient calls while iframe initializes
    }
  }, 250);
}

export function registerYouTubePlayer(player: YTPlayerInstance) {
  _ytPlayer = player;
  _ytPlayerReady = true;
  broadcastError(null);
  startTimePoller();

  try {
    const d = player.getDuration();
    if (typeof d === "number" && isFinite(d) && d > 0) {
      broadcastDuration(d);
    }
  } catch {
    // ignore
  }

  const state = usePlayerStore.getState();
  try {
    player.setVolume(Math.round(Math.max(0, Math.min(1, state.volume)) * 100));
    if (state.isMuted) {
      player.mute();
    } else {
      player.unMute();
    }
    if (state.isPlaying) {
      player.playVideo();
    } else {
      player.pauseVideo();
    }
  } catch {
    // ignore
  }
}

export function unregisterYouTubePlayer() {
  _ytPlayer = null;
  _ytPlayerReady = false;
}

export function handleYouTubeStateChange(
  ytState: number,
  player: YTPlayerInstance,
) {
  _ytPlayer = player;
  _ytPlayerReady = true;

  try {
    const d = player.getDuration();
    if (typeof d === "number" && isFinite(d) && d > 0) {
      broadcastDuration(d);
    }
    const t = player.getCurrentTime();
    if (typeof t === "number" && isFinite(t)) {
      broadcastTime(t);
    }
  } catch {
    // ignore
  }

  const store = usePlayerStore.getState();

  switch (ytState) {
    case YTPlayerState.PLAYING:
      broadcastError(null);
      if (!store.isPlaying) {
        store.play();
      }
      break;
    case YTPlayerState.PAUSED:
      if (store.isPlaying) {
        store.pause();
      }
      break;
    case YTPlayerState.ENDED:
      store.next();
      break;
    default:
      break;
  }
}

export function handleYouTubeFatalError(message: string) {
  console.error("[ArchiveTune] YouTube IFrame Player error:", message);
  broadcastError(message);
  const store = usePlayerStore.getState();
  store.pause();
  setTimeout(() => {
    const s = usePlayerStore.getState();
    if (!s.isPlaying) s.next();
  }, 3000);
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
  const [error, setError] = useState<string | null>(_lastError);

  const currentTrackRef = useRef("");

  useEffect(() => {
    startTimePoller();

    const onTime: TimeListener = (t) => setCurrentTime(t);
    const onDur: DurationListener = (d) => setDuration(d);
    const onErr: ErrorListener = (err) => setError(err);

    timeListeners.add(onTime);
    durationListeners.add(onDur);
    errorListeners.add(onErr);

    return () => {
      timeListeners.delete(onTime);
      durationListeners.delete(onDur);
      errorListeners.delete(onErr);
    };
  }, []);

  // Fetch track metadata (scrubbed via /api/stream?mode=json) & lyrics
  const loadTrackMetadata = useCallback(async (videoId: string) => {
    broadcastError(null);
    broadcastTime(0);
    broadcastDuration(0);

    try {
      let response = await fetch(
        `/api/stream?videoId=${encodeURIComponent(videoId)}&mode=json`,
      );
      if (!response.ok) {
        response = await fetch(
          `/api/innertube/player?videoId=${encodeURIComponent(videoId)}`,
        );
      }
      if (!response.ok) return;

      const payload = (await response.json()) as ParsedPlayerResponse;

      if (
        payload.song &&
        payload.playabilityStatus !== "ERROR" &&
        payload.song.title !== "Unavailable" &&
        payload.song.title !== "Error"
      ) {
        const store = usePlayerStore.getState();
        if (store.currentTrack?.videoId === payload.song.videoId) {
          store.enrichCurrentTrack(payload.song);

          const song = payload.song;
          const artistName = (song.artists ?? [])
            .map((a) =>
              a.name
                .replace(/\s*-\s*Topic$/i, "")
                .replace(/\s*-?\s*Vevo$/i, "")
                .trim(),
            )
            .filter(Boolean)
            .join(", ");
          const durationSec = song.duration ? parseInt(song.duration, 10) : 0;
          if (durationSec > 0) {
            broadcastDuration(durationSec);
          }
          if (song.title) {
            fetchLyricsForTrack(videoId, song.title, artistName, durationSec);
          }
        }
      } else {
        const track = usePlayerStore.getState().currentTrack;
        if (track?.videoId === videoId && track.title) {
          const artistName = (track.artists ?? [])
            .map((a) => a.name.trim())
            .filter(Boolean)
            .join(", ");
          const durationSec = track.duration ? parseInt(track.duration, 10) : 0;
          fetchLyricsForTrack(videoId, track.title, artistName, durationSec);
        }
      }
    } catch (fetchError) {
      console.warn("[ArchiveTune] Metadata fetch warning:", fetchError);
    }
  }, []);

  // When currentTrack changes, reset state, fetch metadata/lyrics, and wire MediaSession
  useEffect(() => {
    if (!currentTrack?.videoId) return;
    if (currentTrackRef.current === currentTrack.videoId) return;
    currentTrackRef.current = currentTrack.videoId;

    const initialDuration = currentTrack.duration
      ? parseInt(currentTrack.duration, 10)
      : 0;
    if (initialDuration > 0 && isFinite(initialDuration)) {
      setDuration(initialDuration);
    }

    void loadTrackMetadata(currentTrack.videoId);

    addToHistory(currentTrack);

    updateMediaSession(currentTrack, {
      onPlay: () => {
        if (_ytPlayer && _ytPlayerReady) {
          _ytPlayer.playVideo();
        }
        play();
      },
      onPause: () => {
        if (_ytPlayer && _ytPlayerReady) {
          _ytPlayer.pauseVideo();
        }
        pause();
      },
      onNext: next,
      onPrevious: previous,
    });
  }, [currentTrack, loadTrackMetadata, next, pause, play, previous]);

  // Volume / mute changes -> YT.Player
  useEffect(() => {
    if (!_ytPlayer || !_ytPlayerReady) return;
    try {
      _ytPlayer.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
      if (isMuted) {
        _ytPlayer.mute();
      } else {
        _ytPlayer.unMute();
      }
    } catch {
      // ignore
    }
  }, [volume, isMuted]);

  // Play/pause toggle -> YT.Player
  useEffect(() => {
    if (!_ytPlayer || !_ytPlayerReady) return;
    try {
      if (isPlaying) {
        _ytPlayer.playVideo();
      } else {
        _ytPlayer.pauseVideo();
      }
    } catch {
      // ignore
    }
  }, [isPlaying]);

  const seek = useCallback((time: number) => {
    if (_ytPlayer && _ytPlayerReady) {
      try {
        _ytPlayer.seekTo(time, true);
      } catch {
        // ignore
      }
    }
    broadcastTime(time);
  }, []);

  return { currentTime, duration, error, seek };
}
