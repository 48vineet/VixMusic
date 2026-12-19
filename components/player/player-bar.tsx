"use client";

import {
  handleYouTubeFatalError,
  handleYouTubeStateChange,
  registerYouTubePlayer,
  unregisterYouTubePlayer,
  useAudioPlayer,
} from "@/lib/player/audio";
import { useEffect, useRef, useState } from "react";
import { Expand, ListMusic, Music2, Repeat, Repeat1, Shuffle } from "lucide-react";
import { usePlayerStore } from "@/lib/player/store";
import { LyricsPanel } from "@/components/player/lyrics-panel";
import { YouTubeIframePlayer } from "@/components/player/youtube-iframe-player";
import { Thumbnail } from "@/components/ui/thumbnail";
import { useDesktopPane } from "@/components/layout/desktop-pane-context";
import { PlayerSearchField, PlayerSearchMobile, PlayerSearchProvider } from "@/components/player/player-search";

// ── Icons ────────────────────────────────────────────────────────────────────

function IconPrev({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M11.3 5.2a1.2 1.2 0 0 1 1.9 1v11.6a1.2 1.2 0 0 1-1.9 1L3.1 13a1.2 1.2 0 0 1 0-2l8.2-5.8Zm9 0a1.2 1.2 0 0 1 1.9 1v11.6a1.2 1.2 0 0 1-1.9 1L12.1 13a1.2 1.2 0 0 1 0-2l8.2-5.8Z" />
    </svg>
  );
}

function IconNext({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M12.7 5.2a1.2 1.2 0 0 0-1.9 1v11.6a1.2 1.2 0 0 0 1.9 1l8.2-5.8a1.2 1.2 0 0 0 0-2l-8.2-5.8Zm-9 0a1.2 1.2 0 0 0-1.9 1v11.6a1.2 1.2 0 0 0 1.9 1l8.2-5.8a1.2 1.2 0 0 0 0-2L3.7 5.2Z" />
    </svg>
  );
}

function IconPlay({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M5 3.5v17l16-8.5z" />
    </svg>
  );
}

function IconPause({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
      <rect x="4" y="3" width="6" height="18" rx="3" />
      <rect x="14" y="3" width="6" height="18" rx="3" />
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
      className={`player-transport-skip flex items-center justify-center text-white/45 ${className}`}
    >
      <span className="player-skip-glyph">{children}</span>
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

export function ArtworkAmbience({ videoId }: { videoId: string }) {
  const [layers, setLayers] = useState([{ id: videoId, active: true }]);
  const currentId = useRef(videoId);

  useEffect(() => {
    if (currentId.current === videoId) return;
    currentId.current = videoId;
    setLayers((previous) => [...previous, { id: videoId, active: false }]);
  }, [videoId]);

  function activate(id: string) {
    if (currentId.current !== id) return;
    setLayers((previous) => previous.map((layer) => ({ ...layer, active: layer.id === id })));
    window.setTimeout(() => {
      if (currentId.current === id) setLayers((previous) => previous.filter((layer) => layer.id === id));
    }, 1500);
  }

  return (
    <div className="player-ambience pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {layers.map((layer) => (
        <img
          key={layer.id}
          src={`https://i.ytimg.com/vi/${layer.id}/hqdefault.jpg`}
          alt=""
          onLoad={() => activate(layer.id)}
          onError={() => activate(layer.id)}
          className={`player-ambience-art absolute inset-0 h-full w-full object-cover ${layer.active ? "is-active" : ""}`}
        />
      ))}
      <div className="player-ambience-grade absolute inset-0" />
    </div>
  );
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
  const [isClosing, setIsClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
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

  useEffect(() => {
    if (expanded) setIsClosing(false);
    return () => {
      if (closeTimer.current) {
        clearTimeout(closeTimer.current);
        closeTimer.current = null;
      }
    };
  }, [expanded]);

  function closePlayer() {
    if (isClosing) return;
    setIsClosing(true);
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      toggleExpanded();
    }, 440);
  }

  if (!expanded || !currentTrack) return null;

  const liked = likedIds.has(currentTrack.videoId);

  // Show the lyrics panel only when at least one result has actually arrived.
  // While loading we keep the player centred — no layout shift until lyrics land.
  const hasLyrics = (lyricsData?.results?.length ?? 0) > 0;
  const lyricsLoading = lyricsData?.loading ?? false;

  return (
    <div className={`expanded-player-screen fixed inset-0 z-30 overflow-hidden bg-[var(--color-background)] ${isClosing ? "is-closing" : ""}`}>
      {/* Artwork-derived color wash crossfades with each track. */}
      <ArtworkAmbience videoId={currentTrack.videoId} />

      {/* Floating close */}
      <button
        type="button"
        onClick={closePlayer}
        disabled={isClosing}
        className="absolute left-6 top-6 z-10 rounded-full border border-white/10 bg-black/20 px-4 py-2 text-xs text-white/70 backdrop-blur-md transition-colors hover:bg-black/40 hover:text-white disabled:pointer-events-none"
      >
        ↓ Close
      </button>

      {/* Stage — centred when no lyrics, asymmetric when lyrics are present */}
      <div
        className={`expanded-player-stage relative mx-auto flex h-full min-h-0 w-full max-w-[1500px] flex-col gap-6 px-5 pb-8 pt-16 sm:px-8 md:flex-row md:items-center md:gap-[clamp(2rem,6vw,6rem)] md:px-12 md:pb-12 md:pt-16 lg:px-16 ${
          !hasLyrics ? "md:justify-center" : ""
        }`}
      >
        {/* Left rail — artwork + controls */}
        <div
          className={`expanded-player-left flex w-full shrink-0 flex-col justify-center gap-5 md:gap-7 ${
            hasLyrics
              ? "mx-auto max-w-[min(70vw,22rem)] md:mx-0 md:w-[min(34vw,25rem)] md:max-w-none"
              : "mx-auto max-w-[min(70vw,24rem)] md:mx-0 md:w-[min(34vw,27rem)] md:max-w-none"
          }`}
        >
          <div className={`music-record aspect-square overflow-hidden rounded-full bg-[#090909] p-[3.5%] shadow-2xl shadow-black/60 ring-1 ring-white/15 ${isPlaying ? "music-record-playing" : ""}`}>
            <Thumbnail
              src={getHighResThumbnail(currentTrack)}
              alt={currentTrack.title}
              className="music-record-label h-full w-full rounded-full object-cover"
            />
            <span className="music-record-hole" aria-hidden="true" />
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-bold tracking-tight text-white md:text-[clamp(1.35rem,2vw,2rem)]">{currentTrack.title}</h2>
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
              <IconPrev size={32} />
            </GhostButton>
            <button
              type="button"
              onClick={isPlaying ? pause : play}
              className={`player-transport-toggle relative flex items-center justify-center text-white ${isPlaying ? "is-playing" : ""}`}
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              <span className={`player-toggle-glyph ${isPlaying ? "is-away" : ""}`}><IconPlay size={40} /></span>
              <span className={`player-toggle-glyph ${isPlaying ? "" : "is-away"}`}><IconPause size={40} /></span>
            </button>
            <GhostButton onClick={next} label="Next">
              <IconNext size={32} />
            </GhostButton>
          </div>
        </div>

        {/* Right — lyrics panel; hidden until at least one provider returns results */}
        {hasLyrics && (
          <div className="expanded-player-lyrics flex min-h-0 flex-1 flex-col md:h-[min(78vh,850px)] md:py-4">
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
  const { pane, togglePane } = useDesktopPane();
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const play = usePlayerStore((state) => state.play);
  const pause = usePlayerStore((state) => state.pause);
  const next = usePlayerStore((state) => state.next);
  const previous = usePlayerStore((state) => state.previous);
  const shuffle = usePlayerStore((state) => state.shuffle);
  const repeatMode = usePlayerStore((state) => state.repeatMode);
  const toggleShuffle = usePlayerStore((state) => state.toggleShuffle);
  const toggleRepeat = usePlayerStore((state) => state.toggleRepeat);
  const volume = usePlayerStore((state) => state.volume);
  const isMuted = usePlayerStore((state) => state.isMuted);
  const setVolume = usePlayerStore((state) => state.setVolume);
  const toggleQueue = usePlayerStore((state) => state.toggleQueue);
  const toggleExpanded = usePlayerStore((state) => state.toggleExpanded);
  const likedIds = usePlayerStore((state) => state.likedIds);
  const toggleLike = usePlayerStore((state) => state.toggleLike);

  const { currentTime, duration, error, seek } = useAudioPlayer();

  function openPane(kind: "lyrics" | "queue") {
    if (window.matchMedia("(min-width: 1280px)").matches) {
      togglePane(kind);
    } else if (kind === "queue") {
      toggleQueue();
    } else {
      toggleExpanded();
    }
  }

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

      <div className="pointer-events-none fixed inset-x-3 bottom-4 z-20 md:inset-x-0 md:top-4 md:bottom-auto md:px-4">
        <div className="pointer-events-auto relative mx-auto grid w-[min(100%,560px)] grid-cols-[minmax(0,1fr)_auto] grid-rows-1 items-center gap-x-2 rounded-[18px] bg-[#101012] px-3 py-[9px] shadow-[0_18px_70px_rgba(0,0,0,0.45)] md:flex md:h-[72px] md:w-[min(92vw,1040px)] md:rounded-[22px] md:bg-[#101012] md:px-5 md:py-1">
          <PlayerSearchProvider>

          {/* Left — track info + like (1/3) */}
          <div className="flex w-full min-w-0 items-center gap-2 md:w-[30%] md:gap-3 xl:w-[26%]">
            <button
              type="button"
              onClick={toggleExpanded}
              className="flex min-w-0 flex-1 items-center gap-2 text-left md:gap-4"
            >
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-[10px] bg-white/5 ring-1 ring-white/10 md:h-11 md:w-11 md:rounded-[8px]">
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
                <p className="truncate text-sm font-semibold text-white/90 md:text-sm">
                  {currentTrack?.title ?? "Nothing playing"}
                </p>
                <p className="truncate text-xs text-white/45 md:text-xs">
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
                className={`hidden shrink-0 p-1.5 transition-colors md:inline-flex md:p-2 ${likedIds.has(currentTrack.videoId) ? "text-red-400" : "text-white/25 hover:text-white/70"
                  }`}
              >
                <IconHeart filled={likedIds.has(currentTrack.videoId)} size={20} />
              </button>
            )}
          </div>


          {/* Center — transport + seek (1/3, always centered) */}
          <div className="contents md:flex md:w-[30%] md:flex-col md:items-center md:gap-1 xl:w-[26%]">
            <div className="player-bar-controls flex items-center justify-end gap-0.5 md:justify-center md:gap-1 xl:gap-3">
              <PlayerSearchMobile />
              <GhostButton onClick={toggleShuffle} label={shuffle ? "Turn shuffle off" : "Turn shuffle on"} className={`player-bar-icon hidden h-10 w-10 lg:flex ${shuffle ? "text-white" : ""}`}>
                <Shuffle size={17} />
              </GhostButton>
              <GhostButton onClick={previous} label="Previous" className="hidden player-transport-compact md:flex">
                <IconPrev size={24} />
              </GhostButton>
              <button
                type="button"
                onClick={isPlaying ? pause : play}
                className={`player-transport-toggle player-transport-compact relative flex items-center justify-center text-white ${isPlaying ? "is-playing" : ""}`}
                aria-label={isPlaying ? "Pause" : "Play"}
              >
                <span className={`player-toggle-glyph ${isPlaying ? "is-away" : ""}`}><IconPlay size={26} /></span>
                <span className={`player-toggle-glyph ${isPlaying ? "" : "is-away"}`}><IconPause size={26} /></span>
              </button>
              <GhostButton onClick={next} label="Next" className="player-transport-compact">
                <IconNext size={24} />
              </GhostButton>
              <GhostButton onClick={toggleRepeat} label={`Repeat ${repeatMode}`} className={`player-bar-icon hidden h-10 w-10 lg:flex ${repeatMode !== "off" ? "text-white" : ""}`}>
                {repeatMode === "one" ? <Repeat1 size={17} /> : <Repeat size={17} />}
              </GhostButton>
            </div>
            <div className="player-bar-progress hidden w-full max-w-sm items-center gap-2 md:flex md:gap-2">
              <span className="w-10 text-right text-[10px] leading-none tabular-nums text-white/40">
                {formatTime(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 0}
                value={Math.min(currentTime, duration || 0)}
                onChange={(e) => seek(Number(e.target.value))}
                className="player-range h-[3px] flex-1 cursor-pointer accent-white"
              />
              <span className="w-10 text-[10px] leading-none tabular-nums text-white/40">{formatTime(duration)}</span>
            </div>
          </div>

          {/* Right — lyrics, queue and volume (1/3) */}
          <div className="hidden min-w-0 items-center justify-end gap-2 md:flex md:w-[40%] xl:w-[48%]">
            <PlayerSearchField />
            <div className="hidden shrink-0 items-center gap-1 xl:flex">
              <GhostButton onClick={() => openPane("lyrics")} label="Lyrics" className={`player-bar-icon h-10 w-10 ${pane === "lyrics" ? "text-white" : ""}`}>
                <Music2 size={20} />
              </GhostButton>
              <GhostButton onClick={() => openPane("queue")} label="Queue" className={`player-bar-icon h-10 w-10 ${pane === "queue" ? "text-white" : ""}`}>
                <ListMusic size={22} />
              </GhostButton>
              <div className="hidden items-center gap-1.5 lg:flex">
                <span className="text-white/30">
                  <IconVolume size={18} />
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="player-range h-1 w-12 cursor-pointer accent-white"
                />
              </div>
              <GhostButton onClick={toggleExpanded} label="Expand player" className="player-bar-icon h-10 w-10">
                <Expand size={18} />
              </GhostButton>
            </div>
          </div>


          </PlayerSearchProvider>
        </div>
      </div>
    </>
  );
}

