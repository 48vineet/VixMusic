"use client";

import Link from "next/link";

import type { Album, Artist, Playlist, Song } from "@/lib/models/types";
import { usePlayerStore } from "@/lib/player/store";

function hexToRgba(hex: string, alpha: number) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function Artwork({ src, alt, tileColor }: { src?: string; alt: string; tileColor?: string }) {
  if (!src && tileColor) {
    return (
      <div
        className="aspect-square w-full overflow-hidden rounded-2xl"
        style={{
          background: `linear-gradient(135deg, ${hexToRgba(tileColor, 0.85)} 0%, ${hexToRgba(tileColor, 0.45)} 100%)`,
        }}
      />
    );
  }
  return (
    <div className="aspect-square w-full overflow-hidden rounded-2xl bg-white/5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src ?? "https://placehold.co/400x400/1a1a1a/ffffff?text=ArchiveTune"} alt={alt} className="h-full w-full object-cover" />
    </div>
  );
}

export function SongCard({ song, queue }: { song: Song; queue?: Song[] }) {
  const playTrack = usePlayerStore((state) => state.playTrack);

  return (
    <button
      type="button"
      onClick={() => playTrack(song, queue)}
      className="flex w-full items-center gap-4 rounded-2xl border border-white/5 bg-white/5 p-3 text-left hover:bg-white/10"
    >
      <div className="h-14 w-14 overflow-hidden rounded-xl bg-white/5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={song.thumbnailUrl || `https://i.ytimg.com/vi/${song.videoId}/mqdefault.jpg`} alt={song.title} className="h-full w-full object-cover" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-white">{song.title}</p>
        <p className="truncate text-sm text-white/60">{song.artists.map((artist) => artist.name).join(", ") || "Unknown artist"}</p>
      </div>
      <span className="text-xs text-white/50">{song.duration ?? "--:--"}</span>
    </button>
  );
}

export function AlbumCard({ album }: { album: Album }) {
  return (
    <Link href={`/album/${album.id}`} className="block space-y-3 rounded-3xl bg-white/5 p-3 hover:bg-white/10">
      <Artwork src={album.thumbnailUrl} alt={album.title} />
      <div>
        <p className="truncate font-medium text-white">{album.title}</p>
        <p className="text-sm text-white/60">Album</p>
      </div>
    </Link>
  );
}

export function ArtistCard({ artist }: { artist: Artist }) {
  return (
    <Link href={`/artist/${artist.id ?? artist.name}`} className="block space-y-3 rounded-3xl bg-white/5 p-3 hover:bg-white/10">
      <Artwork src={artist.thumbnailUrl} alt={artist.name} />
      <div>
        <p className="truncate font-medium text-white">{artist.name}</p>
        <p className="text-sm text-white/60">Artist</p>
      </div>
    </Link>
  );
}

export function PlaylistCard({ playlist }: { playlist: Playlist }) {
  const href = playlist.params
    ? `/playlist/${playlist.id}?params=${encodeURIComponent(playlist.params)}`
    : `/playlist/${playlist.id}`;

  return (
    <Link href={href} className="block space-y-3 rounded-3xl bg-white/5 p-3 hover:bg-white/10">
      <Artwork src={playlist.thumbnailUrl} alt={playlist.title} tileColor={playlist.tileColor} />
      <div>
        <p className="truncate font-medium text-white">{playlist.title}</p>
        <p className="truncate text-sm text-white/60">{playlist.subtitle ?? "Playlist"}</p>
      </div>
    </Link>
  );
}
