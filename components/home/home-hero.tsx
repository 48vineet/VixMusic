"use client";

import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePlayerStore } from "@/lib/player/store";
import { useLoginModal } from "@/components/auth/login-modal-context";
import { Thumbnail } from "@/components/ui/thumbnail";
import type { Song } from "@/lib/models/types";

function songImage(song: Song) {
  return song.thumbnailUrl || `https://i.ytimg.com/vi/${song.videoId}/hqdefault.jpg`;
}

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

function HeroArtwork({
  songId,
  src,
  alt,
  className,
  activeOpacity,
}: {
  songId: string;
  src: string;
  alt: string;
  className: string;
  activeOpacity: string;
}) {
  const [layers, setLayers] = useState([{ id: songId, src, active: true, ready: false }]);
  const currentId = useRef(songId);
  const cleanupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedIds = useRef(new Set<string>());

  const activate = useCallback((id: string) => {
    if (currentId.current !== id) return;
    loadedIds.current.add(id);
    setLayers((previous) => previous.map((layer) => ({
      ...layer,
      ready: layer.ready || layer.id === id,
      active: layer.id === id,
    })));
    if (cleanupTimer.current) clearTimeout(cleanupTimer.current);
    cleanupTimer.current = setTimeout(() => {
      if (currentId.current === id) {
        loadedIds.current.forEach((loadedId) => {
          if (loadedId !== id) loadedIds.current.delete(loadedId);
        });
        setLayers((previous) => previous.filter((layer) => layer.id === id));
      }
    }, 1400);
  }, []);

  useEffect(() => {
    currentId.current = songId;
    if (loadedIds.current.has(songId)) {
      activate(songId);
    } else {
      setLayers((previous) => previous.some((layer) => layer.id === songId)
        ? previous
        : [...previous, { id: songId, src, active: false, ready: false }]);
    }
  }, [songId, src, activate]);

  useEffect(() => () => {
    if (cleanupTimer.current) clearTimeout(cleanupTimer.current);
  }, []);

  return (
    <>
      {layers.map((layer) => (
        <Thumbnail
          key={layer.id}
          src={layer.src}
          alt={alt}
          aria-hidden="true"
          onLoad={() => activate(layer.id)}
          className={`${className} transition-opacity duration-[1200ms] ease-in-out motion-reduce:transition-none ${layer.active ? activeOpacity : "opacity-0"}`}
        />
      ))}
    </>
  );
}

export function HomeHero({ song, queue, greeting }: { song: Song; queue: Song[]; greeting: string }) {
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const isPlaying = usePlayerStore((state) => state.isPlaying);
  const play = usePlayerStore((state) => state.play);
  const pause = usePlayerStore((state) => state.pause);
  const playTrack = usePlayerStore((state) => state.playTrack);
  const { requireAuth } = useLoginModal();

  const selected = currentTrack ?? song;
  const selectedIsPlaying = isPlaying && currentTrack?.videoId === selected.videoId;
  const image = songImage(selected);
  const artist = artistLine(selected);

  function handlePlay() {
    if (currentTrack?.videoId === selected.videoId) {
      if (isPlaying) pause();
      else play();
      return;
    }
    requireAuth(() => playTrack(selected, queue));
  }

  return (
    <section className="relative -mx-4 -mt-6 h-[clamp(430px,60svh,600px)] overflow-visible bg-[#101012] md:-mx-6 md:-mt-6 md:h-[clamp(430px,68vh,640px)]">
      <div className="absolute inset-x-0 top-0 -bottom-[84px] overflow-hidden">
        <HeroArtwork songId={selected.videoId} src={image} alt="" className="absolute -inset-[12%] h-[124%] w-[124%] scale-110 object-cover blur-[32px]" activeOpacity="opacity-55" />
        <div className="absolute inset-0 bg-[#101012]/55" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_76%_45%,rgba(124,58,237,.18),transparent_54%)]" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#101012]/90 via-[#101012]/45 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#101012]/20 via-transparent to-[#101012]" />
        <div className="absolute right-0 top-0 h-[calc(100%+44px)] w-[48%] md:w-[clamp(260px,42%,600px)]">
          <HeroArtwork songId={selected.videoId} src={image} alt="" className="absolute inset-0 h-full w-full object-cover [mask-image:linear-gradient(90deg,transparent_0%,#000_25%,#000_76%,transparent_100%)]" activeOpacity="opacity-100" />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#101012]" />
        </div>
      </div>

      <div className="relative z-10 flex h-full items-end px-5 pb-8 md:px-8 md:pb-10">
        <div className="min-w-0 max-w-[92%] md:max-w-[min(68%,760px)]">
          <p className="mb-3 text-sm font-semibold tracking-wide text-white/75 md:text-base">{greeting}</p>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-white/60">
            {selectedIsPlaying ? "Now playing" : "Continue listening"}
          </p>
          <h1 className="line-clamp-2 text-[clamp(32px,5vw,58px)] font-bold leading-[1.02] tracking-[-0.05em] text-white [text-shadow:0_2px_28px_rgba(0,0,0,.32)]">
            {selected.title}
          </h1>
          <p className="mt-2 max-w-full truncate text-sm text-white/70 md:text-base">{artist}</p>
          <button
            type="button"
            onClick={handlePlay}
            aria-label={selectedIsPlaying ? "Pause featured track" : "Play featured track"}
            className="mt-5 inline-flex h-11 w-fit self-start items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#121214] shadow-[0_6px_28px_rgba(0,0,0,.2)] transition-transform active:scale-[0.96]"
          >
            {selectedIsPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
            {selectedIsPlaying ? "Pause" : "Play"}
          </button>
        </div>
      </div>
    </section>
  );
}
