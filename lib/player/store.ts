"use client";

import { create } from "zustand";

import type { Song } from "@/lib/models/types";

// ── localStorage helpers (inline to avoid circular import with lib/storage) ──

function _getLikedIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const arr = JSON.parse(localStorage.getItem("at_liked") ?? "[]") as Array<{ videoId: string }>;
    return new Set(arr.map((s) => s.videoId));
  } catch { return new Set(); }
}

function _saveLiked(song: Song, liked: boolean): Set<string> {
  try {
    const arr = JSON.parse(localStorage.getItem("at_liked") ?? "[]") as Song[];
    const filtered = arr.filter((s) => s.videoId !== song.videoId);
    const next = liked ? [song, ...filtered] : filtered;
    localStorage.setItem("at_liked", JSON.stringify(next));
    return new Set(next.map((s) => s.videoId));
  } catch { return new Set(); }
}

/** A single provider's result. */
export interface LyricsResult {
  provider: string;
  lyrics: string;
}

/** Lyrics data stored globally so it survives LyricsPanel mount/unmount cycles. */
export interface LyricsState {
  /** The videoId these lyrics belong to. */
  videoId: string;
  /** All results collected across all providers (in arrival order). */
  results: LyricsResult[];
  /** Index into results[] the user has selected (default 0 = first winner). */
  selectedIndex: number;
  /** True while at least one provider fetch is still in flight. */
  loading: boolean;
}

interface PlayerState {
  queue: Song[];
  currentTrack: Song | null;
  currentIndex: number;
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  repeatMode: "off" | "all" | "one";
  shuffle: boolean;
  queueOpen: boolean;
  expanded: boolean;
  /** Current lyrics data — null means nothing fetched yet for this session. */
  lyricsData: LyricsState | null;
  setQueue: (queue: Song[], startIndex?: number) => void;
  playTrack: (track: Song, queue?: Song[]) => void;
  play: () => void;
  pause: () => void;
  next: () => void;
  previous: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleRepeat: () => void;
  toggleShuffle: () => void;
  toggleQueue: () => void;
  toggleExpanded: () => void;
  addToQueue: (track: Song) => void;
  /** Append similar songs, if the queue is still the one `seed` started. */
  appendRadio: (seed: Song, songs: Song[]) => void;
  /** Liked video IDs in this session (mirrors localStorage at_liked) */
  likedIds: Set<string>;
  toggleLike: (song: Song) => void;
  /** Merge richer metadata from the player response into the current track. */
  enrichCurrentTrack: (song: Partial<Song>) => void;
  /** Set lyrics loading state for a videoId (clears previous results). */
  setLyricsLoading: (videoId: string) => void;
  /** Append one provider result; marks loading=false when all providers done. */
  addLyricsResult: (videoId: string, result: LyricsResult | null) => void;
  /** Mark all providers done (called when the last one settles). */
  setLyricsDone: (videoId: string) => void;
  /** User selects a different provider result by index. */
  selectLyricsResult: (index: number) => void;
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  queue: [],
  currentTrack: null,
  currentIndex: -1,
  isPlaying: false,
  isMuted: false,
  volume: 0.8,
  repeatMode: "off",
  shuffle: false,
  queueOpen: false,
  expanded: false,
  lyricsData: null,
  likedIds: _getLikedIds(),
  setQueue: (queue, startIndex = 0) =>
    set({
      queue,
      currentIndex: queue.length ? startIndex : -1,
      currentTrack: queue[startIndex] ?? null,
      isPlaying: queue.length > 0,
      lyricsData: null,
    }),
  playTrack: (track, queue) => {
    const prevVideoId = get().currentTrack?.videoId;
    const isNewTrack = prevVideoId !== track.videoId;

    if (queue?.length) {
      const index = queue.findIndex((item) => item.videoId === track.videoId);
      set({
        queue,
        currentIndex: index >= 0 ? index : 0,
        currentTrack: track,
        isPlaying: true,
        lyricsData: isNewTrack ? null : get().lyricsData,
      });
      return;
    }

    const currentQueue = get().queue;
    const index = currentQueue.findIndex((item) => item.videoId === track.videoId);
    set({
      currentTrack: track,
      currentIndex: index,
      isPlaying: true,
      lyricsData: isNewTrack ? null : get().lyricsData,
    });
  },
  play: () => set({ isPlaying: true }),
  pause: () => set({ isPlaying: false }),
  next: () => {
    const { queue, currentIndex, repeatMode, shuffle } = get();
    if (!queue.length) {
      return;
    }

    if (repeatMode === "one") {
      set({ currentTrack: queue[currentIndex] ?? queue[0], isPlaying: true });
      return;
    }

    const nextIndex = shuffle
      ? Math.floor(Math.random() * queue.length)
      : currentIndex + 1 < queue.length
        ? currentIndex + 1
        : repeatMode === "all"
          ? 0
          : currentIndex;

    set({
      currentIndex: nextIndex,
      currentTrack: queue[nextIndex] ?? queue[0],
      isPlaying: nextIndex !== currentIndex || repeatMode !== "off",
    });
  },
  previous: () => {
    const { queue, currentIndex } = get();
    if (!queue.length) {
      return;
    }

    const previousIndex = currentIndex > 0 ? currentIndex - 1 : 0;
    set({
      currentIndex: previousIndex,
      currentTrack: queue[previousIndex] ?? queue[0],
      isPlaying: true,
    });
  },
  setVolume: (volume) => set({ volume, isMuted: volume === 0 }),
  toggleMute: () => set((state) => ({ isMuted: !state.isMuted })),
  toggleRepeat: () =>
    set((state) => ({
      repeatMode:
        state.repeatMode === "off"
          ? "all"
          : state.repeatMode === "all"
            ? "one"
            : "off",
    })),
  toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),
  toggleQueue: () => set((state) => ({ queueOpen: !state.queueOpen })),
  toggleExpanded: () => set((state) => ({ expanded: !state.expanded })),
  addToQueue: (track) => set((state) => ({ queue: [...state.queue, track] })),
  appendRadio: (seed, songs) =>
    set((state) => {
      if (state.queue[0] !== seed) return {};
      const queued = new Set(state.queue.map((song) => song.videoId));
      return { queue: [...state.queue, ...songs.filter((song) => !queued.has(song.videoId))] };
    }),
  toggleLike: (song) =>
    set((state) => {
      const isLiked = state.likedIds.has(song.videoId);
      const likedIds = _saveLiked(song, !isLiked);
      return { likedIds };
    }),
  enrichCurrentTrack: (song) =>
    set((state) => {
      if (!state.currentTrack || state.currentTrack.videoId !== song.videoId) {
        return {};
      }
      const validTitle =
        song.title &&
        song.title !== "Unavailable" &&
        song.title !== "Error" &&
        song.title !== "Unknown Track"
          ? song.title
          : undefined;
      const validDuration =
        song.duration && song.duration !== "0" ? song.duration : undefined;
      return {
        currentTrack: {
          ...state.currentTrack,
          title: validTitle ?? state.currentTrack.title,
          artists: (song.artists?.length ? song.artists : null) ?? state.currentTrack.artists,
          duration: validDuration ?? state.currentTrack.duration,
          thumbnailUrl: song.thumbnailUrl ?? state.currentTrack.thumbnailUrl,
          album: song.album ?? state.currentTrack.album,
        },
      };
    }),
  setLyricsLoading: (videoId) =>
    set({ lyricsData: { videoId, results: [], selectedIndex: 0, loading: true } }),
  addLyricsResult: (videoId, result) =>
    set((state) => {
      if (state.currentTrack?.videoId !== videoId) return {};
      if (!result) return {};
      const prev = state.lyricsData;
      if (!prev || prev.videoId !== videoId) return {};
      return {
        lyricsData: {
          ...prev,
          results: [...prev.results, result],
        },
      };
    }),
  setLyricsDone: (videoId) =>
    set((state) => {
      if (state.currentTrack?.videoId !== videoId) return {};
      const prev = state.lyricsData;
      if (!prev || prev.videoId !== videoId) return {};
      return { lyricsData: { ...prev, loading: false } };
    }),
  selectLyricsResult: (index) =>
    set((state) => {
      if (!state.lyricsData) return {};
      return { lyricsData: { ...state.lyricsData, selectedIndex: index } };
    }),
}));
