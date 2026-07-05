"use client";

import { useAudioPlayer } from "@/lib/player/audio";
import { usePlayerStore } from "@/lib/player/store";
import { LyricsPanel } from "@/components/player/lyrics-panel";

// ── Icons ────────────────────────────────────────────────────────────────────

function IconPrev() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
    </svg>
  );
}

function IconNext() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M6 18l8.5-6L6 6v12zm2-8.14 5.5 3.89L8 17.14V9.86zM16 6h2v12h-2z" />
    </svg>
  );
}

function IconPlay() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function IconPause() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
      <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
    </svg>
  );
}

function IconHeart({ filled }: { filled: boolean }) {
  return filled ? (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
      <path d="M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zm-4.4 15.55-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87C13.46 5.99 14.96 5 16.5 5c2 0 3.5 1.5 3.5 3.5 0 2.89-3.14 5.74-7.9 10.05z" />
    </svg>
  );
}

function IconQueue() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
      <path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z" />
    </svg>
  );
}

function IconVolume() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
      <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z" />
    </svg>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatTime(s: number): string {
  if (!isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function getHighResThumbnail(track: { videoId: string; thumbnailUrl?: string }): string {
  // For the expanded player, always use YouTube's max resolution thumbnail
  return `https://i.ytimg.com/vi/${track.videoId}/maxresdefault.jpg`;
}

function getPlayerBarThumbnail(track: { videoId: string; thumbnailUrl?: string }): string {
  // For the small player bar, use the provided URL or a standard quality fallback
  return track.thumbnailUrl || `https://i.ytimg.com/vi/${track.videoId}/mqdefault.jpg`;
}

// ── QueueSheet ────────────────────────────────────────────────────────────────

export function QueueSheet() {
  const queue = usePlayerStore((state) => state.queue);
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const queueOpen = usePlayerStore((state) => state.queueOpen);
  const toggleQueue = usePlayerStore((state) => state.toggleQueue);
  const playTrack = usePlayerStore((state) => state.playTrack);

  if (!queueOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-40 w-full max-w-sm border-l border-white/10 bg-[var(--color-surface)] p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">Queue</h2>
        <button type="button" onClick={toggleQueue} className="text-sm text-white/60 hover:text-white">
          Close
        </button>
      </div>
      <div className="space-y-2 overflow-y-auto pb-24">
        {queue.map((song) => {
          const active = currentTrack?.videoId === song.videoId;
          return (
            <button
              key={song.videoId}
              type="button"
              onClick={() => playTrack(song, queue)}
              className={`w-full rounded-2xl px-4 py-3 text-left ${active ? "bg-[var(--color-accent)] text-white" : "bg-white/5 text-white/80"}`}
            >
              <p className="truncate font-medium">{song.title}</p>
              <p className="truncate text-sm text-white/60">{song.artists.map((a) => a.name).join(", ")}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── FullPlayer ────────────────────────────────────────────────────────────────

interface FullPlayerProps {
  currentTime: number;
  duration: number;
  seek: (time: number) => void;
}

export function FullPlayer({ currentTime, duration, seek }: FullPlayerProps) {
  const expanded = usePlayerStore((state) => state.expanded);
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const play = usePlayerStore((state) => state.play);
  const pause = usePlayerStore((state) => state.pause);
  const next = usePlayerStore((state) => state.next);
  const previous = usePlayerStore((state) => state.previous);
  const toggleExpanded = usePlayerStore((state) => state.toggleExpanded);
  const likedIds = usePlayerStore((state) => state.likedIds);
  const toggleLike = usePlayerStore((state) => state.toggleLike);

  if (!expanded || !currentTrack) return null;

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[var(--color-background)]/95 backdrop-blur">
      {/* Header */}
      <div className="shrink-0 px-6 pt-6 pb-4">
        <button type="button" onClick={toggleExpanded} className="text-sm text-white/60 hover:text-white">
          ↓ Close
        </button>
      </div>

      {/* Body: two-column on md+, stacked on mobile */}
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pb-6 md:flex-row md:overflow-hidden">

        {/* Left column — artwork + controls */}
        <div className="mx-auto flex w-full max-w-sm shrink-0 flex-col gap-6 md:mx-0 md:w-80 md:overflow-y-auto">
          {/* Artwork */}
          <div className="aspect-square overflow-hidden rounded-[2rem] bg-white/5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={getHighResThumbnail(currentTrack)}
              alt={currentTrack.title}
              className="h-full w-full object-cover"
            />
          </div>

          {/* Title / artist */}
          <div>
            <h2 className="text-3xl font-semibold text-white">{currentTrack.title}</h2>
            <p className="mt-1 text-white/60">{currentTrack.artists.map((a) => a.name).join(", ")}</p>
          </div>

          {/* Seek bar */}
          <div className="flex flex-col gap-1">
            <input
              type="range"
              min={0}
              max={duration || 0}
              value={Math.min(currentTime, duration || 0)}
              onChange={(e) => seek(Number(e.target.value))}
              className="w-full accent-[var(--color-accent)]"
            />
            <div className="flex justify-between text-xs text-white/40">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => currentTrack && toggleLike(currentTrack)}
              className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                currentTrack && likedIds.has(currentTrack.videoId)
                  ? "text-red-400 hover:text-red-300"
                  : "bg-white/10 text-white/60 hover:bg-white/20 hover:text-white"
              }`}
              aria-label="Like"
            >
              <IconHeart filled={!!(currentTrack && likedIds.has(currentTrack.videoId))} />
            </button>
            <button
              type="button"
              onClick={previous}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              aria-label="Previous"
            >
              <IconPrev />
            </button>
            <button
              type="button"
              onClick={isPlaying ? pause : play}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-accent)] text-white hover:opacity-90"
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? <IconPause /> : <IconPlay />}
            </button>
            <button
              type="button"
              onClick={next}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              aria-label="Next"
            >
              <IconNext />
            </button>
          </div>
        </div>

        {/* Right column — lyrics: takes remaining height; panel scrolls internally */}
        <div className="flex min-h-[20rem] flex-1 flex-col md:overflow-hidden">
          <LyricsPanel currentTime={currentTime} audioDuration={duration} />
        </div>

      </div>
    </div>
  );
}

// ── PlayerBar ─────────────────────────────────────────────────────────────────

export function PlayerBar() {
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const play = usePlayerStore((state) => state.play);
  const pause = usePlayerStore((state) => state.pause);
  const next = usePlayerStore((state) => state.next);
  const previous = usePlayerStore((state) => state.previous);
  const volume = usePlayerStore((state) => state.volume);
  const setVolume = usePlayerStore((state) => state.setVolume);
  const toggleQueue = usePlayerStore((state) => state.toggleQueue);
  const toggleExpanded = usePlayerStore((state) => state.toggleExpanded);
  const likedIds = usePlayerStore((state) => state.likedIds);
  const toggleLike = usePlayerStore((state) => state.toggleLike);

  // Single call to useAudioPlayer — shared singleton Audio element underneath
  const { currentTime, duration, error, seek } = useAudioPlayer();

  return (
    <>
      {/* Pass audio state down so FullPlayer never calls useAudioPlayer() itself */}
      <FullPlayer currentTime={currentTime} duration={duration} seek={seek} />
      <QueueSheet />

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-black/90 px-4 py-3 backdrop-blur md:px-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 md:flex-row md:items-center md:gap-0">

          {/* Track info + like */}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={toggleExpanded}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-white/5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={currentTrack ? getPlayerBarThumbnail(currentTrack) : "https://placehold.co/96x96/1a1a1a/ffffff?text=%E2%99%AA"}
                  alt={currentTrack?.title ?? "No track"}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="truncate font-medium text-white">{currentTrack?.title ?? "Nothing playing"}</p>
                <p className="truncate text-sm text-white/60">
                  {error
                    ? <span className="text-red-400">{error}</span>
                    : (currentTrack?.artists.map((a) => a.name).join(", ") ?? "Pick something from the feed")}
                </p>
              </div>
            </button>
            {currentTrack && (
              <button
                type="button"
                onClick={() => toggleLike(currentTrack)}
                aria-label="Like"
                className={`shrink-0 transition-colors ${
                  likedIds.has(currentTrack.videoId) ? "text-red-400" : "text-white/30 hover:text-white/70"
                }`}
              >
                <IconHeart filled={likedIds.has(currentTrack.videoId)} />
              </button>
            )}
          </div>

          {/* Seek + transport */}
          <div className="flex flex-1 flex-col items-center gap-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={previous}
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:text-white"
                aria-label="Previous"
              >
                <IconPrev />
              </button>
              <button
                type="button"
                onClick={isPlaying ? pause : play}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-accent)] text-white hover:opacity-90"
                aria-label={isPlaying ? "Pause" : "Play"}
              >
                {isPlaying ? <IconPause /> : <IconPlay />}
              </button>
              <button
                type="button"
                onClick={next}
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:text-white"
                aria-label="Next"
              >
                <IconNext />
              </button>
              <button
                type="button"
                onClick={toggleQueue}
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:text-white"
                aria-label="Queue"
              >
                <IconQueue />
              </button>
            </div>
            {/* Progress bar */}
            <div className="flex w-full max-w-sm items-center gap-2">
              <span className="w-8 text-right text-xs text-white/40">{formatTime(currentTime)}</span>
              <input
                type="range"
                min={0}
                max={duration || 0}
                value={Math.min(currentTime, duration || 0)}
                onChange={(e) => seek(Number(e.target.value))}
                className="flex-1 accent-[var(--color-accent)]"
              />
              <span className="w-8 text-xs text-white/40">{formatTime(duration)}</span>
            </div>
          </div>

          {/* Volume */}
          <div className="flex flex-1 items-center justify-end gap-2 md:max-w-48">
            <span className="text-white/50"><IconVolume /></span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-24 accent-[var(--color-accent)] md:w-full"
            />
          </div>

        </div>
      </div>
    </>
  );
}
