import { SongCard } from "@/components/cards/song-card";
import type { Song } from "@/lib/models/types";
import { getBaseUrl } from "@/lib/server";

interface AlbumData {
  title: string;
  subtitle?: string;
  artistName?: string;
  artistId?: string;
  thumbnailUrl?: string;
  songs: Song[];
}

async function getAlbumData(id: string): Promise<AlbumData | null> {
  const baseUrl = await getBaseUrl();
  const response = await fetch(
    `${baseUrl}/api/innertube/browse?browseId=${encodeURIComponent(id)}`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    return null;
  }

  const data = await response.json();
  return {
    title: data.metadata?.title ?? "Album",
    subtitle: data.metadata?.subtitle,
    artistName: data.metadata?.artistName,
    artistId: data.metadata?.artistId,
    thumbnailUrl: data.metadata?.thumbnailUrl,
    songs: (data.songs ?? []) as Song[],
  };
}

export default async function AlbumPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getAlbumData(id);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8">
      <section className="flex gap-6 rounded-[2rem] bg-[var(--color-surface)] p-6">
        {data?.thumbnailUrl && (
          <div className="h-40 w-40 shrink-0 overflow-hidden rounded-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={data.thumbnailUrl} alt={data.title} className="h-full w-full object-cover" />
          </div>
        )}
        <div className="flex flex-col justify-end">
          <p className="text-sm text-white/50">Album</p>
          <h1 className="mt-2 text-4xl font-semibold text-white">{data?.title ?? "Album"}</h1>
          {data?.artistName && (
            <p className="mt-2 text-white/60">{data.artistName}</p>
          )}
          {data?.subtitle && (
            <p className="mt-1 text-sm text-white/40">{data.subtitle}</p>
          )}
        </div>
      </section>
      <section className="space-y-3">
        {data?.songs.length ? (
          data.songs.map((song) => <SongCard key={song.videoId} song={song} queue={data.songs} />)
        ) : (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-white/60">
            No tracks found for this album.
          </div>
        )}
      </section>
    </div>
  );
}
