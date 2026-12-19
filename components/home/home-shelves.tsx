"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useLoginModal } from "@/components/auth/login-modal-context";
import { Thumbnail } from "@/components/ui/thumbnail";
import { usePlayerStore } from "@/lib/player/store";
import type { Album, Artist, HomeSection, Playlist, Song } from "@/lib/models/types";

type HomeItem = Song | Album | Artist | Playlist;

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
    .join(", ") || "Unknown artist";
}

function playlistHref(playlist: Playlist) {
  return playlist.params
    ? `/playlist/${playlist.id}?params=${encodeURIComponent(playlist.params)}`
    : `/playlist/${playlist.id}`;
}

function itemKey(item: HomeItem) {
  if ("videoId" in item) return item.videoId;
  if ("name" in item) return item.id ?? item.name;
  return item.id;
}

function SquareCard({ item, queue }: { item: HomeItem; queue: Song[] }) {
  const playTrack = usePlayerStore((state) => state.playTrack);
  const { requireAuth } = useLoginModal();
  let href: string | undefined;
  let image: string | undefined;
  let title: string;
  let subtitle: string;
  let round = false;

  if ("videoId" in item) {
    image = songImage(item);
    title = item.title;
    subtitle = artistLine(item);
  } else if ("name" in item) {
    href = `/artist/${item.id ?? item.name}`;
    image = item.thumbnailUrl;
    title = item.name;
    subtitle = "Artist";
    round = true;
  } else if (item.id.startsWith("MPRE")) {
    href = `/album/${item.id}`;
    image = item.thumbnailUrl;
    title = item.title;
    subtitle = "Album";
  } else {
    href = playlistHref(item);
    image = item.thumbnailUrl;
    title = item.title;
    subtitle = (item as Playlist).subtitle || "Playlist";
  }

  const body = (
    <>
      <div className={`relative aspect-square overflow-hidden rounded-[20px] bg-white/[0.04] ${round ? "rounded-full" : ""}`}>
        <Thumbnail src={image} alt={title} className="h-full w-full object-cover" />
      </div>
      <p className="mt-2 truncate text-[13px] font-semibold text-white/90">{title}</p>
      <p className="mt-0.5 truncate text-[11px] text-white/45">{subtitle}</p>
    </>
  );

  if ("videoId" in item) {
    return (
      <button type="button" onClick={() => requireAuth(() => playTrack(item, queue))} className="w-[min(54vw,236px)] shrink-0 text-left md:w-[min(15vw,210px)]">
        {body}
      </button>
    );
  }
  return <Link href={href!} className="w-[min(54vw,236px)] shrink-0 text-left md:w-[min(15vw,210px)]">{body}</Link>;
}

function VideoCard({ song, queue }: { song: Song; queue: Song[] }) {
  const playTrack = usePlayerStore((state) => state.playTrack);
  const { requireAuth } = useLoginModal();
  return (
    <button type="button" onClick={() => requireAuth(() => playTrack(song, queue))} className="relative h-[135px] w-[240px] shrink-0 overflow-hidden rounded-xl bg-white/[0.04] text-left">
      <Thumbnail src={songImage(song)} alt="" className="h-full w-full object-cover" />
      <span className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/75 to-transparent px-3 pb-8 pt-3">
        <span className="line-clamp-2 text-sm font-semibold text-white">{song.title}</span>
        <span className="mt-0.5 block truncate text-xs text-white/65">{artistLine(song)}</span>
      </span>
    </button>
  );
}

function CollectionCard({ item }: { item: Playlist }) {
  return (
    <Link href={playlistHref(item)} className="w-[min(46vw,200px)] shrink-0 text-left md:w-[min(14vw,198px)]">
      <div className="aspect-square w-full overflow-hidden rounded-[20px] border border-white/[0.06] bg-white/[0.04]">
        <Thumbnail src={item.thumbnailUrl} alt={item.title} className="h-full w-full object-cover" />
      </div>
      <p className="mt-2 line-clamp-2 text-[13px] font-semibold leading-snug text-white/90">{item.title}</p>
      <p className="mt-0.5 truncate text-[11px] text-white/50">{item.subtitle || "Playlist"}</p>
    </Link>
  );
}

function SectionShelf({ section, queue }: { section: HomeSection; queue: Song[] }) {
  const songs = section.items.filter((item): item is Song => "videoId" in item);
  const allSongs = songs.length === section.items.length;
  const videos = allSongs && songs.length > 0 && songs.every((song) => song.isMusicVideo);
  const collections = section.items.length > 0 && section.items.every((item) => !("videoId" in item) && !("name" in item) && !item.id.startsWith("MPRE"));

  return (
    <section className="py-1">
      <div className="mb-2 flex items-center justify-between px-5 md:px-6">
        <h2 className="truncate text-[16px] font-semibold tracking-tight text-white/90">{section.title}</h2>
        <ChevronRight size={18} strokeWidth={1.9} className="shrink-0 text-white/40" aria-hidden="true" />
      </div>

      <div className="flex gap-4 overflow-x-auto px-5 pb-1 md:px-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {section.items.map((item) => {
          if (videos && "videoId" in item) return <VideoCard key={item.videoId} song={item} queue={queue} />;
          if (collections && !("videoId" in item) && !("name" in item) && !item.id.startsWith("MPRE")) return <CollectionCard key={item.id} item={item} />;
          return <SquareCard key={itemKey(item)} item={item} queue={queue} />;
        })}
      </div>
    </section>
  );
}

export function HomeShelves({ sections, queue }: { sections: HomeSection[]; queue: Song[] }) {
  return (
    <div className="space-y-6 pb-8 pt-1 md:space-y-7 md:pb-10">
      {sections.map((section) => <SectionShelf key={section.title} section={section} queue={queue} />)}
    </div>
  );
}
