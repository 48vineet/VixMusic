"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { loadBeat } from "@/lib/player/beat";
import { usePlayerStore } from "@/lib/player/store";
import { playWithRadio } from "@/lib/player/up-next";
import { songArtwork, songArtworkFallback } from "@/lib/thumbnail";
import { useLoginModal } from "@/components/auth/login-modal-context";
import { LiquidDrag } from "@/components/ui/liquid-drag";
import type { Song } from "@/lib/models/types";
import { Reveal } from "@/components/ui/reveal";

export interface Suggestion {
  song: Song;
  /** Why it is suggested, such as "Because you played ...". */
  reason: string;
}

// Edge to edge, with its text on the left line of the shelves below
const CANVAS = "page-bleed page-line relative -mt-6";
// Top padding clears the floating search bar
const LAYOUT =
  "relative flex h-[600px] flex-col items-center justify-end pb-8 pt-20 text-center md:h-[clamp(500px,72vh,680px)] md:items-start md:justify-center md:pb-10 md:pt-40 md:text-left";
const GREETING = "absolute top-20 text-lg font-semibold tracking-tight text-white/80 md:left-0 md:top-28 md:text-xl";
const ROUND_BUTTON =
  "grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white/85 backdrop-blur-md transition-colors hover:bg-white/20 hover:text-white";

function artistLine(song: Song) {
  return song.artists
    .map((artist) => artist.name.trim())
    .filter((name, index, names) =>
      name &&
      !/^[,&·•|]+$/.test(name) &&
      !/^\d+(?:\.\d+)?\s*[KMB]?\s+(?:plays|views)$/i.test(name) &&
      names.indexOf(name) === index,
    )
    .join(", ") || "VixMusic";
}

/** Song titles carry notes like "(From ...)" that would shrink the big title to fit. */
function shortTitle(title: string) {
  if (title.length <= 22) return title;
  const short = title.split(/\s*[([|]|\s+[-–]\s+/)[0].trim() || title;
  return short.length > 36 ? `${short.slice(0, 35).trimEnd()}…` : short;
}

/** Same size as the hero, so the shelves below don't jump when it arrives. */
export function HomeHeroPlaceholder({ greeting }: { greeting: string }) {
  return (
    <section aria-busy="true" className={CANVAS}>
      <div className={LAYOUT}>
        <h1 className={GREETING}>{greeting}</h1>
      </div>
    </section>
  );
}

/** Suggested songs on a music canvas, to drag through and play. Remount it with a new `key` to change them. */
export function HomeHero({ suggestions, greeting }: { suggestions: Suggestion[]; greeting: string }) {
  const [index, setIndex] = useState(0);
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const play = usePlayerStore((state) => state.play);
  const pause = usePlayerStore((state) => state.pause);
  const { requireAuth } = useLoginModal();

  // Lets the waves follow the song
  useEffect(() => {
    if (currentTrack && isPlaying) void loadBeat(currentTrack);
  }, [currentTrack, isPlaying]);

  const items = useMemo(() => suggestions.map(({ song }) => ({
    title: shortTitle(song.title),
    image: songArtwork(song),
    fallbackImage: songArtworkFallback(song.videoId),
  })), [suggestions]);

  const { song, reason } = suggestions[index];
  const isCurrent = currentTrack?.videoId === song.videoId;
  const songIsPlaying = isCurrent && isPlaying;

  function handlePlay() {
    if (!isCurrent) requireAuth(() => void playWithRadio(song));
    else if (isPlaying) pause();
    else play();
  }

  return (
    <LiquidDrag
      items={items}
      playing={isPlaying}
      playingImage={isPlaying && currentTrack ? songArtwork(currentTrack) : undefined}
      playingFallbackImage={currentTrack ? songArtworkFallback(currentTrack.videoId) : undefined}
      onIndexChange={setIndex}
      ariaLabel="Suggested songs"
      className={CANVAS}
      // The colors run on behind the first shelf before they fade out
      canvasClassName="-bottom-40"
    >
      <div className={LAYOUT}>
        {/* The waves run along this line */}
        <div data-liquid-wave aria-hidden="true" className="absolute inset-x-0 top-[38%] h-px md:top-1/2" />
        <div className="flex w-full flex-col items-center md:max-w-[66%] md:items-start">
          <h1 className={GREETING}>{greeting}</h1>
          {/* The canvas draws the title over this one */}
          <h2
            data-liquid-title
            title={song.title}
            className="line-clamp-2 h-[2.2em] w-full text-[34px] font-bold leading-[1.06] tracking-[-0.035em] text-white group-data-[painted=true]/liquid:opacity-0 md:text-[clamp(44px,6vw,92px)]"
          >
            {items[index].title}
          </h2>
          <Reveal className="mt-3 w-full md:mt-5">
            <p className="truncate text-base font-medium text-white/90 md:text-lg">{artistLine(song)}</p>
            <p className="mt-1 truncate text-sm text-white/60">{songIsPlaying ? "Now playing" : reason}</p>
            <div className="mt-5 flex w-fit max-w-full flex-wrap items-center justify-center gap-3 rounded-full max-md:mx-auto group-focus-visible/liquid:ring-2 group-focus-visible/liquid:ring-white/60 group-focus-visible/liquid:ring-offset-8 group-focus-visible/liquid:ring-offset-transparent md:mt-7 md:justify-start">
              <button
                type="button"
                onClick={handlePlay}
                aria-label={`${songIsPlaying ? "Pause" : "Play"} ${song.title}`}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-7 text-sm font-semibold text-[#121214] transition-transform active:scale-[0.96]"
              >
                {songIsPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                {songIsPlaying ? "Pause" : "Play"}
              </button>
              {suggestions.length > 1 && (
                <>
                  <button type="button" data-liquid-step="-1" aria-label="Previous song" className={ROUND_BUTTON}>
                    <ChevronLeft size={20} aria-hidden="true" />
                  </button>
                  <button type="button" data-liquid-step="1" aria-label="Next song" className={ROUND_BUTTON}>
                    <ChevronRight size={20} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </Reveal>
        </div>
      </div>
    </LiquidDrag>
  );
}
