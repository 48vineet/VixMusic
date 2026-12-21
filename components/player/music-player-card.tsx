"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  ChevronUp,
  Heart,
  ListMusic,
  Maximize2,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { LiquidMetalBorder } from "@/components/ui/liquid-metal-border";
import { Thumbnail } from "@/components/ui/thumbnail";
import type { Song } from "@/lib/models/types";
import { usePlayerStore } from "@/lib/player/store";
import { songArtwork, songArtworkFallback } from "@/lib/thumbnail";
import { cn } from "@/lib/utils";

const ICON_BUTTON =
  "grid shrink-0 place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500 disabled:pointer-events-none disabled:opacity-40";
const MUTED = "text-zinc-500 hover:text-zinc-200";
const ACTIVE = "text-[var(--color-accent-soft)]";

export function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return "0:00";
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function artistNames(song: Song) {
  return song.artists.map((artist) => artist.name).join(", ");
}

function Equalizer({ playing }: { playing: boolean }) {
  return (
    <span className={cn("flex h-3.5 items-end gap-[2px]", ACTIVE)} aria-hidden="true">
      {[0.55, 1, 0.7, 0.85].map((height, i) => (
        <motion.span
          key={i}
          className="w-[3px] rounded-full bg-current"
          initial={false}
          animate={{ height: playing ? ["30%", `${height * 100}%`, "45%", `${height * 80}%`, "30%"] : "25%" }}
          transition={
            playing
              ? { duration: 0.9 + i * 0.15, repeat: Infinity, ease: "easeInOut", delay: i * 0.1 }
              : { duration: 0.3 }
          }
        />
      ))}
    </span>
  );
}

function PlayGlyph({ playing, className }: { playing: boolean; className: string }) {
  // Only the incoming icon animates, so the button is never blank
  return (
    <motion.span
      key={playing ? "pause" : "play"}
      initial={{ scale: 0.6, rotate: -45 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{ duration: 0.15 }}
    >
      {playing ? (
        <Pause className={cn("fill-current", className)} />
      ) : (
        <Play className={cn("ml-0.5 fill-current", className)} />
      )}
    </motion.span>
  );
}

function SeekBar({ currentTime, duration, seek }: { currentTime: number; duration: number; seek: (time: number) => void }) {
  // While dragging, the bar follows the pointer and playback only jumps on release
  const [dragTime, setDragTime] = useState<number | null>(null);
  const time = Math.min(dragTime ?? currentTime, duration);
  const percent = duration ? (time / duration) * 100 : 0;

  const timeAt = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1) * duration;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!duration) return;
    if (event.key === "ArrowRight") seek(Math.min(currentTime + 5, duration - 0.5));
    else if (event.key === "ArrowLeft") seek(Math.max(currentTime - 5, 0));
    else if (event.key === "Home") seek(0);
    else return;
    event.preventDefault();
  };

  return (
    <div>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(time)}
        aria-valuetext={`${formatTime(time)} of ${formatTime(duration)}`}
        // Stops text selection, which would make the browser cancel the next drag
        onMouseDown={(event) => {
          event.preventDefault();
          event.currentTarget.focus();
        }}
        onPointerDown={(event) => {
          if (!duration) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragTime(timeAt(event));
        }}
        onPointerMove={(event) => {
          if (dragTime !== null) setDragTime(timeAt(event));
        }}
        onPointerUp={(event) => {
          if (dragTime === null) return;
          seek(timeAt(event));
          setDragTime(null);
        }}
        onPointerCancel={() => setDragTime(null)}
        onKeyDown={onKeyDown}
        className="relative flex h-4 cursor-pointer touch-none items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
      >
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-zinc-100" style={{ width: `${percent}%` }} />
        </div>
        <span
          className={cn(
            "absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-100 shadow-md ring-2 ring-[#131315] transition-transform",
            dragTime !== null && "scale-125",
          )}
          style={{ left: `${percent}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between text-[11px] tabular-nums text-zinc-500">
        <span>{formatTime(time)}</span>
        <span>-{formatTime(duration - time)}</span>
      </div>
    </div>
  );
}

function UpNext() {
  const queue = usePlayerStore((state) => state.queue);
  const currentIndex = usePlayerStore((state) => state.currentIndex);
  const open = usePlayerStore((state) => state.queueOpen);
  const toggleQueue = usePlayerStore((state) => state.toggleQueue);
  const playTrack = usePlayerStore((state) => state.playTrack);
  const upNext = queue.slice(currentIndex + 1);

  return (
    <div className="mt-3 rounded-2xl bg-white/[0.04] ring-1 ring-white/[0.06]">
      <button
        type="button"
        aria-expanded={open}
        onClick={toggleQueue}
        className="flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
      >
        <span className="flex items-center gap-2 text-xs font-medium text-zinc-300">
          <ListMusic className="h-3.5 w-3.5 text-zinc-500" />
          Up next
          <span className="text-zinc-500">
            · {upNext.length} {upNext.length === 1 ? "song" : "songs"}
          </span>
        </span>
        <ChevronDown className={cn("h-4 w-4 text-zinc-500 transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden"
          >
            <ul className="scrollbar-hidden max-h-[min(216px,calc(100dvh-440px))] overflow-y-auto overscroll-contain px-1.5 pb-1.5">
              {upNext.map((song, i) => (
                <li key={`${song.videoId}-${i}`}>
                  <button
                    type="button"
                    onClick={() => playTrack(song, queue)}
                    className="group flex w-full items-center gap-3 rounded-xl px-1.5 py-1.5 text-left transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
                  >
                    <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-lg bg-zinc-800">
                      <Thumbnail src={songArtwork(song, 120)} alt="" className="h-full w-full object-cover" />
                      <span className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                        <Play className="h-3 w-3 fill-white text-white" />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-zinc-100">{song.title}</span>
                      <span className="block truncate text-[11px] text-zinc-500">{artistNames(song)}</span>
                    </span>
                    <span className="text-[11px] tabular-nums text-zinc-500">{song.duration}</span>
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface MusicPlayerCardProps {
  currentTime: number;
  duration: number;
  error: string | null;
  seek: (time: number) => void;
  onLyrics: () => void;
  lyricsOpen: boolean;
}

export function MusicPlayerCard({ currentTime, duration, error, seek, onLyrics, lyricsOpen }: MusicPlayerCardProps) {
  // null = not chosen yet: full card from md up, mini player on phones
  const [minimized, setMinimized] = useState<boolean | null>(null);
  const [direction, setDirection] = useState(1);
  const store = usePlayerStore();
  const { currentTrack: track, isPlaying, isMuted, volume, shuffle, repeatMode, queue, currentIndex } = store;

  const playing = isPlaying && Boolean(track);
  const liked = track ? store.likedIds.has(track.videoId) : false;
  const title = track?.title ?? "Nothing playing";
  const subtitle = error ?? (track ? artistNames(track) : "Pick something from the feed");
  const togglePlay = () => (isPlaying ? store.pause() : store.play());

  const next = () => {
    setDirection(1);
    store.next();
  };
  const previous = () => {
    if (currentTime > 3) {
      seek(0);
      return;
    }
    setDirection(-1);
    store.previous();
  };

  const mini = (
    <div className="flex items-center gap-1 p-2">
      <button
        type="button"
        onClick={store.toggleExpanded}
        disabled={!track}
        aria-label="Open full player"
        className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500"
      >
        <span className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-zinc-800">
          <Thumbnail src={track ? songArtwork(track, 120) : undefined} alt="" className="h-full w-full object-cover" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-zinc-50">{title}</span>
          <span className={cn("block truncate text-xs text-zinc-400", error && "text-red-400")}>{subtitle}</span>
        </span>
      </button>
      <button type="button" aria-label={playing ? "Pause" : "Play"} disabled={!track} onClick={togglePlay} className={cn(ICON_BUTTON, "h-10 w-10 text-zinc-50")}>
        <PlayGlyph playing={playing} className="h-5 w-5" />
      </button>
      <button type="button" aria-label="Next track" disabled={!track} onClick={next} className={cn(ICON_BUTTON, "h-10 w-10 text-zinc-300")}>
        <SkipForward className="h-4 w-4 fill-current" />
      </button>
      <button type="button" aria-label="Show player card" onClick={() => setMinimized(false)} className={cn(ICON_BUTTON, "h-10 w-8", MUTED)}>
        <ChevronUp className="h-4 w-4" />
      </button>
    </div>
  );

  const card = (
    <div className="p-4">
      <div className="flex items-center justify-between pl-1">
        <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          <Equalizer playing={playing} />
          {playing ? "Now playing" : track ? "Paused" : "Ready"}
        </div>
        <div className="flex items-center">
          <button type="button" aria-label="Lyrics" aria-pressed={lyricsOpen} disabled={!track} onClick={onLyrics} className={cn(ICON_BUTTON, "h-8 w-8", lyricsOpen ? ACTIVE : MUTED)}>
            <Music2 className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Expand player" disabled={!track} onClick={store.toggleExpanded} className={cn(ICON_BUTTON, "h-8 w-8", MUTED)}>
            <Maximize2 className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Minimize player" onClick={() => setMinimized(true)} className={cn(ICON_BUTTON, "h-8 w-8", MUTED)}>
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-2 flex items-center gap-4">
        <div className="relative h-24 w-24 shrink-0">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={track?.videoId ?? "empty"}
              initial={{ opacity: 0, x: direction * 24, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: playing ? 1 : 0.94 }}
              exit={{ opacity: 0, x: direction * -24, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 260, damping: 26 }}
              className="h-24 w-24 overflow-hidden rounded-2xl bg-zinc-800 shadow-lg shadow-black/40 ring-1 ring-white/10"
            >
              <Thumbnail
                src={track ? songArtwork(track) : undefined}
                fallbackSrc={track ? songArtworkFallback(track.videoId) : undefined}
                alt=""
                className={cn("h-full w-full object-cover transition-transform duration-700", playing && "scale-105")}
              />
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold tracking-tight text-zinc-50" title={track?.title}>{title}</p>
          <p className={cn("mt-0.5 truncate text-sm text-zinc-400", error && "text-red-400")}>{subtitle}</p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              aria-label={liked ? "Remove from liked songs" : "Add to liked songs"}
              aria-pressed={liked}
              disabled={!track}
              onClick={() => track && store.toggleLike(track)}
              className={cn(ICON_BUTTON, "h-8 w-8 ring-1", liked ? "bg-rose-500/10 text-rose-400 ring-rose-500/30" : "text-zinc-500 ring-zinc-700 hover:text-zinc-200")}
            >
              <Heart className={cn("h-4 w-4", liked && "fill-current")} />
            </button>
            {currentIndex >= 0 && (
              <span className="shrink-0 rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] font-medium tabular-nums text-zinc-400">
                {currentIndex + 1} / {queue.length}
              </span>
            )}
            <button type="button" aria-label={isMuted ? "Unmute" : "Mute"} onClick={store.toggleMute} className={cn(ICON_BUTTON, "ml-auto h-7 w-7", MUTED)}>
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.01}
              value={isMuted ? 0 : volume}
              onChange={(event) => store.setVolume(Number(event.target.value))}
              className="player-range h-1 w-14 min-w-0 cursor-pointer"
            />
          </div>
        </div>
      </div>

      <div className="mt-3 px-1">
        <SeekBar currentTime={currentTime} duration={duration} seek={seek} />
      </div>

      <div className="mt-1 flex items-center justify-between px-1">
        <button type="button" aria-label="Shuffle" aria-pressed={shuffle} onClick={store.toggleShuffle} className={cn(ICON_BUTTON, "relative h-9 w-9", shuffle ? ACTIVE : MUTED)}>
          <Shuffle className="h-4 w-4" />
          {shuffle && <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-current" />}
        </button>
        <motion.button type="button" aria-label="Previous track" whileTap={{ scale: 0.9 }} disabled={!track} onClick={previous} className={cn(ICON_BUTTON, "h-11 w-11 text-zinc-200 hover:bg-zinc-800")}>
          <SkipBack className="h-5 w-5 fill-current" />
        </motion.button>
        <motion.button
          type="button"
          aria-label={playing ? "Pause" : "Play"}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.92 }}
          disabled={!track}
          onClick={togglePlay}
          className={cn(ICON_BUTTON, "h-14 w-14 bg-zinc-50 text-zinc-900 shadow-[0_8px_20px_-6px_rgba(0,0,0,0.6)]")}
        >
          <PlayGlyph playing={playing} className="h-6 w-6" />
        </motion.button>
        <motion.button type="button" aria-label="Next track" whileTap={{ scale: 0.9 }} disabled={!track} onClick={next} className={cn(ICON_BUTTON, "h-11 w-11 text-zinc-200 hover:bg-zinc-800")}>
          <SkipForward className="h-5 w-5 fill-current" />
        </motion.button>
        <button type="button" aria-label={`Repeat: ${repeatMode}`} onClick={store.toggleRepeat} className={cn(ICON_BUTTON, "relative h-9 w-9", repeatMode !== "off" ? ACTIVE : MUTED)}>
          {repeatMode === "one" ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
          {repeatMode !== "off" && <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-current" />}
        </button>
      </div>

      <UpNext />
    </div>
  );

  return (
    <LiquidMetalBorder active={playing}>
      {minimized !== false && <div className={cn(minimized === null && "md:hidden")}>{mini}</div>}
      {minimized !== true && <div className={cn(minimized === null && "hidden md:block")}>{card}</div>}
    </LiquidMetalBorder>
  );
}
