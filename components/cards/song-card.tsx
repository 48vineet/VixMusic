"use client";

import Link from "next/link";

import type { Album, Artist, Playlist, Song } from "@/lib/models/types";
import { usePlayerStore } from "@/lib/player/store";
import { playWithRadio } from "@/lib/player/up-next";
import { useLoginModal } from "@/components/auth/login-modal-context";
import { Thumbnail } from "@/components/ui/thumbnail";

function hexToRgba(hex: string, alpha: number) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function Artwork({ src, alt, tileColor, round = false }: { src?: string; alt: string; tileColor?: string; round?: boolean }) {
  if (!src && tileColor) {
    return (
      <div
        className="aspect-square w-full overflow-hidden rounded-[20px]"
        style={{
          background: `linear-gradient(135deg, ${hexToRgba(tileColor, 0.7)} 0%, ${hexToRgba(tileColor, 0.3)} 100%)`,
        }}
      />
    );
  }
  return (
    <div className={`aspect-square w-full overflow-hidden bg-white/[0.04] ${round ? "rounded-full" : "rounded-[20px]"}`}>
      <Thumbnail src={src} alt={alt} className="h-full w-full object-cover" />
    </div>
  );
}

/** Plays through `queue` when given one, otherwise starts a radio of similar songs. */
export function SongCard({ song, queue }: { song: Song; queue?: Song[] }) {
  const playTrack = usePlayerStore((state) => state.playTrack);
  const { requireAuth } = useLoginModal();

  return (
    <button
      type="button"
      onClick={() => requireAuth(() => (queue ? playTrack(song, queue) : void playWithRadio(song)))}
      className="group flex min-w-0 w-full max-w-full items-center gap-3 overflow-hidden rounded-xl p-2 text-left transition-colors duration-150 hover:bg-white/[0.07]"
    >
      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-white/[0.03]">
        <Thumbnail src={song.thumbnailUrl || `https://i.ytimg.com/vi/${song.videoId}/mqdefault.jpg`} alt={song.title} className="h-full w-full object-cover" />
      </div>
      <div className="min-w-0 flex-1 overflow-hidden">
        <p className="truncate text-[13px] font-semibold text-white/90">{song.title}</p>
        <p className="truncate text-[12px] text-white/60">{song.artists.map((artist) => artist.name).join(", ") || "Unknown artist"}</p>
      </div>
      <span className="text-[11px] text-white/50">{song.duration ?? ""}</span>
    </button>
  );
}

export function AlbumCard({ album }: { album: Album }) {
  return (
    <Link href={`/album/${album.id}`} className="group block space-y-2 rounded-[24px] p-2.5 transition-colors duration-150 hover:bg-white/[0.07]">
      <Artwork src={album.thumbnailUrl} alt={album.title} />
      <div className="px-0.5">
        <p className="truncate text-[13px] font-semibold text-white/90">{album.title}</p>
        <p className="text-[12px] text-white/55">Album</p>
      </div>
    </Link>
  );
}

export function ArtistCard({ artist }: { artist: Artist }) {
  return (
    <Link href={`/artist/${artist.id ?? artist.name}`} className="group block space-y-2 rounded-[24px] p-2.5 transition-colors duration-150 hover:bg-white/[0.07]">
      <Artwork src={artist.thumbnailUrl} alt={artist.name} round />
      <div className="px-0.5">
        <p className="truncate text-[13px] font-semibold text-white/90">{artist.name}</p>
        <p className="text-[12px] text-white/55">Artist</p>
      </div>
    </Link>
  );
}

export function PlaylistCard({ playlist }: { playlist: Playlist }) {
  const href = playlist.params
    ? `/playlist/${playlist.id}?params=${encodeURIComponent(playlist.params)}`
    : `/playlist/${playlist.id}`;

  return (
    <Link href={href} className="group block space-y-2 rounded-[24px] p-2.5 transition-colors duration-150 hover:bg-white/[0.07]">
      <Artwork src={playlist.thumbnailUrl} alt={playlist.title} tileColor={playlist.tileColor} />
      <div className="px-0.5">
        <p className="truncate text-[13px] font-semibold text-white/90">{playlist.title}</p>
        <p className="truncate text-[12px] text-white/55">{playlist.subtitle ?? "Playlist"}</p>
      </div>
    </Link>
  );
}
