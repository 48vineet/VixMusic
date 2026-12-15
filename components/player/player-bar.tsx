"use client";

import {
  handleYouTubeFatalError,
  handleYouTubeStateChange,
  registerYouTubePlayer,
  unregisterYouTubePlayer,
  useAudioPlayer,
} from "@/lib/player/audio";
import { usePlayerStore } from "@/lib/player/store";
import { LyricsPanel } from "@/components/player/lyrics-panel";
import { YouTubeIframePlayer } from "@/components/player/youtube-iframe-player";
import { Thumbnail } from "@/components/ui/thumbnail";

// ── Icons ────────────────────────────────────────────────────────────────────

function IconPrev({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
    </svg>
  );
}

function IconNext({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M16 6h2v12h-2zM6 6v12l8.5-6z" />
    </svg>
  );
}

function IconPlay({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function IconPause({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
    </svg>
  );
}

function IconHeart({ filled, size = 18 }: { filled: boolean; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 2}
      aria-hidden="true"
    >
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
    </svg>
  );
}

function IconQueue({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M3 7h2v2H3zm0 4h2v2H3zm0 4h2v2H3zm4-8h14v2H7zm0 4h14v2H7zm0 4h14v2H7z" />
    </svg>
  );
}

function IconVolume({ size = 16 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z" />
    </svg>
  );
}

// ── Primitives ─────────────────────────────────────────────────────────────

function GhostButton({
  onClick,
  label,
  children,
  className = "",
}: {
  onClick: () => void;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`flex items-center justify-center text-white/40 transition-colors hover:text-white ${className}`}
    >
      {children}
    </button>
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
  return `https://i.ytimg.com/vi/${track.videoId}/maxresdefault.jpg`;
}

function getPlayerBarThumbnail(track: { videoId: string; thumbnailUrl?: string }): string {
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
    <div className="fixed inset-y-0 right-0 z-40 w-full max-w-sm border-l border-white/5 bg-[var(--color-surface)] p-6">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-sm font-medium tracking-wide text-white/90">Queue</h2>
        <button
          type="button"
          onClick={toggleQueue}
          className="text-xs text-white/40 transition-colors hover:text-white"
        >
          Close
        </button>
      </div>
      <div className="space-y-1 overflow-y-auto pb-24">
        {queue.map((song) => {
          const active = currentTrack?.videoId === song.videoId;
          return (
            <button
              key={song.videoId}
              type="button"
              onClick={() => playTrack(song, queue)}
              className={`w-full rounded-xl px-3 py-2.5 text-left transition-colors ${active
                ? "bg-[var(--color-accent)] text-white"
                : "text-white/70 hover:bg-white/5 hover:text-white"
                }`}
            >
              <p className="truncate text-sm font-medium">{song.title}</p>
              <p className="truncate text-xs text-white/40">
                {song.artists.map((a) => a.name).join(", ")}
              </p>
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
  const lyricsData = usePlayerStore((state) => state.lyricsData);

  if (!expanded || !currentTrack) return null;

  const liked = likedIds.has(currentTrack.videoId);

  // Show the lyrics panel only when at least one result has actually arrived.
  // While loading we keep the player centred — no layout shift until lyrics land.
  const hasLyrics = (lyricsData?.results?.length ?? 0) > 0;
  const lyricsLoading = lyricsData?.loading ?? false;

  return (
    <div className="fixed inset-0 z-30 overflow-hidden bg-[var(--color-background)]">
      {/* Ambient artwork glow — reacts to the current track */}
      <div className="pointer-events-none absolute inset-0">
        <Thumbnail
          src={getHighResThumbnail(currentTrack)}
          alt=""
          aria-hidden="true"
          className="h-full w-full scale-125 object-cover opacity-40 blur-3xl saturate-150"
        />
        <div className="absolute inset-0 bg-[var(--color-background)]/80 backdrop-blur-2xl" />
      </div>

      {/* Floating close */}
      <button
        type="button"
        onClick={toggleExpanded}
        className="absolute left-6 top-6 z-10 rounded-full border border-white/10 bg-black/20 px-4 py-2 text-xs text-white/70 backdrop-blur-md transition-colors hover:bg-black/40 hover:text-white"
      >
        ↓ Close
      </button>

      {/* Stage — centred when no lyrics, asymmetric when lyrics are present */}
      <div
        className={`relative flex h-full min-h-0 flex-col gap-10 px-6 pb-10 pt-20 md:flex-row md:items-center md:gap-16 md:px-14 md:pt-16 lg:px-20 ${
          !hasLyrics ? "md:justify-center" : ""
        }`}
      >
        {/* Left rail — artwork + controls */}
        <div
          className={`flex w-full shrink-0 flex-col justify-center gap-7 ${
            hasLyrics
              ? "mx-auto max-w-sm md:mx-0 md:w-[20rem]"
              : "mx-auto max-w-sm md:mx-0 md:w-[22rem]"
          }`}
        >
          <div className="aspect-square overflow-hidden rounded-[1.75rem] bg-white/5 shadow-2xl shadow-black/60 ring-1 ring-white/10">
            <Thumbnail
              src={getHighResThumbnail(currentTrack)}
              alt={currentTrack.title}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-bold tracking-tight text-white">{currentTrack.title}</h2>
              <p className="mt-1 truncate text-sm text-white/50">
                {currentTrack.artists.map((a) => a.name).join(", ")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => toggleLike(currentTrack)}
              aria-label="Like"
              className={`mt-1 shrink-0 transition-colors ${liked ? "text-red-400" : "text-white/30 hover:text-white/70"
                }`}
            >
              <IconHeart filled={liked} />
            </button>
          </div>

          {/* Seek */}
          <div className="flex flex-col gap-1.5">
            <input
              type="range"
              min={0}
              max={duration || 0}
              value={Math.min(currentTime, duration || 0)}
              onChange={(e) => seek(Number(e.target.value))}
              className="h-1 w-full cursor-pointer accent-[var(--color-accent)]"
            />
            <div className="flex justify-between text-[11px] tabular-nums text-white/30">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Transport */}
          <div className="flex items-center justify-center gap-8">
            <GhostButton onClick={previous} label="Previous">
              <IconPrev />
            </GhostButton>
            <button
              type="button"
              onClick={isPlaying ? pause : play}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-accent)] text-white shadow-lg shadow-[var(--color-accent)]/30 transition-transform hover:scale-105"
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? <IconPause /> : <IconPlay />}
            </button>
            <GhostButton onClick={next} label="Next">
              <IconNext />
            </GhostButton>
          </div>
        </div>

        {/* Right — lyrics panel; hidden until at least one provider returns results */}
        {hasLyrics && (
          <div className="flex min-h-0 flex-1 flex-col md:h-full md:py-4">
            <LyricsPanel currentTime={currentTime} audioDuration={duration} seek={seek} />
          </div>
        )}

        {/* Loading pill — shown centered below controls while still fetching and no lyrics yet */}
        {!hasLyrics && lyricsLoading && (
          <div className="pointer-events-none absolute bottom-8 left-1/2 -translate-x-1/2">
            <span className="rounded-full border border-white/10 bg-black/30 px-4 py-1.5 text-xs text-white/35 backdrop-blur-md">
              Searching for lyrics…
            </span>
          </div>
        )}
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
  const isMuted = usePlayerStore((state) => state.isMuted);
  const setVolume = usePlayerStore((state) => state.setVolume);
  const toggleQueue = usePlayerStore((state) => state.toggleQueue);
  const toggleExpanded = usePlayerStore((state) => state.toggleExpanded);
  const likedIds = usePlayerStore((state) => state.likedIds);
  const toggleLike = usePlayerStore((state) => state.toggleLike);

  const { currentTime, duration, error, seek } = useAudioPlayer();

  return (
    <>
      <YouTubeIframePlayer
        videoId={currentTrack?.videoId ?? null}
        volume={volume}
        isMuted={isMuted}
        onPlayerReady={registerYouTubePlayer}
        onPlayerDestroyed={unregisterYouTubePlayer}
        onStateChange={handleYouTubeStateChange}
        onFatalError={handleYouTubeFatalError}
      />
      <FullPlayer currentTime={currentTime} duration={duration} seek={seek} />
      <QueueSheet />

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-4 pb-4 md:px-6 md:pb-6">
        <div className="pointer-events-auto mx-auto flex max-w-5xl flex-col items-center gap-4 rounded-2xl border border-white/[0.06] bg-[#0f0f0f]/85 px-5 py-3 shadow-xl backdrop-blur-xl md:flex-row md:gap-6">

          {/* Left — track info + like (1/3) */}
          <div className="flex w-full min-w-0 items-center gap-3 md:w-1/3">
            <button
              type="button"
              onClick={toggleExpanded}
              className="group flex min-w-0 flex-1 items-center gap-4 text-left"
            >
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white/5 transition-opacity group-hover:opacity-80">
                <Thumbnail
                  src={
                    currentTrack
                      ? getPlayerBarThumbnail(currentTrack)
                      : undefined
                  }
                  alt={currentTrack?.title ?? "No track"}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-white/90">
                  {currentTrack?.title ?? "Nothing playing"}
                </p>
                <p className="truncate text-sm text-white/40">
                  {error ? (
                    <span className="text-red-400">{error}</span>
                  ) : (
                    currentTrack?.artists.map((a) => a.name).join(", ") ?? "Pick something from the feed"
                  )}
                </p>
              </div>
            </button>
            {currentTrack && (
              <button
                type="button"
                onClick={() => toggleLike(currentTrack)}
                aria-label="Like"
                className={`shrink-0 p-2 transition-colors ${likedIds.has(currentTrack.videoId) ? "text-red-400" : "text-white/25 hover:text-white/70"
                  }`}
              >
                <IconHeart filled={likedIds.has(currentTrack.videoId)} size={20} />
              </button>
            )}
          </div>


          {/* Center — transport + seek (1/3, always centered) */}
          <div className="flex w-full flex-col items-center gap-2 md:w-1/3">
            <div className="flex items-center gap-7">
              <GhostButton onClick={previous} label="Previous">
                <IconPrev size={26} />
              </GhostButton>
              <button
                type="button"
                onClick={isPlaying ? pause : play}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105"
                aria-label={isPlaying ? "Pause" : "Play"}
              >
                {isPlaying ? <IconPause size={26} /> : <IconPlay size={26} />}
              </button>
              <GhostButton onClick={next} label="Next">
                <IconNext size={26} />
              </GhostButton>
            </div>
            <div className="flex w-full max-w-sm items-center gap-3">
              <span className="w-10 text-right text-xs tabular-nums text-white/40">
                {formatTime(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 0}
                value={Math.min(currentTime, duration || 0)}
                onChange={(e) => seek(Number(e.target.value))}
                className="h-1 flex-1 cursor-pointer accent-white"
              />
              <span className="w-10 text-xs tabular-nums text-white/40">{formatTime(duration)}</span>
            </div>
          </div>

          {/* Right — queue + volume (1/3) */}
          <div className="hidden w-1/3 items-center justify-end gap-6 md:flex">
            <GhostButton onClick={toggleQueue} label="Queue">
              <IconQueue size={24} />
            </GhostButton>
            <div className="flex items-center gap-3">
              <span className="text-white/30">
                <IconVolume size={20} />
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="h-1 w-28 cursor-pointer accent-white"
              />
            </div>
          </div>


        </div>
      </div>
    </>
  );
}

