import { AlbumCard } from "@/components/cards/album-card";
import { ArtistCard } from "@/components/cards/artist-card";
import { SongCard } from "@/components/cards/song-card";
import type { Album, Artist, HomeSection, Song } from "@/lib/models/types";
import { createInnerTube, parseBrowseResponse } from "@/lib/innertube";

interface ArtistData {
  name: string;
  description?: string;
  thumbnailUrl?: string;
  sections: HomeSection[];
  songs: Song[];
  albums: Album[];
  artists: Artist[];
}

async function getArtistData(id: string): Promise<ArtistData | null> {
  try {
    const innertube = await createInnerTube();
    const response = await innertube.browse(id);
    const data = parseBrowseResponse(response);
    return {
      name: data.metadata?.title ?? "Artist",
      description: data.metadata?.description,
      thumbnailUrl: data.metadata?.thumbnailUrl,
      sections: data.sections ?? [],
      songs: data.songs ?? [],
      albums: data.albums ?? [],
      artists: data.artists ?? [],
    };
  } catch {
    return null;
  }
}

export default async function ArtistPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getArtistData(id);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8">
      <section className="flex gap-6 rounded-[2rem] bg-[var(--color-surface)] p-6">
        {data?.thumbnailUrl && (
          <div className="h-32 w-32 shrink-0 overflow-hidden rounded-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={data.thumbnailUrl} alt={data.name} className="h-full w-full object-cover" />
          </div>
        )}
        <div className="flex flex-col justify-end">
          <p className="text-sm text-white/50">Artist</p>
          <h1 className="mt-2 text-4xl font-semibold text-white">{data?.name ?? "Artist"}</h1>
          {data?.description && (
            <p className="mt-2 line-clamp-3 max-w-2xl text-sm text-white/50">{data.description}</p>
          )}
        </div>
      </section>

      {data?.songs.length ? (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-white">Top songs</h2>
          <div className="space-y-3">
            {data.songs.slice(0, 10).map((song) => (
              <SongCard key={song.videoId} song={song} queue={data.songs} />
            ))}
          </div>
        </section>
      ) : null}

      {data?.albums.length ? (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-white">Albums</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {data.albums.map((album) => <AlbumCard key={album.id} album={album} />)}
          </div>
        </section>
      ) : null}

      {data?.artists.length ? (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-white">Related artists</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {data.artists.map((artist) => <ArtistCard key={artist.id ?? artist.name} artist={artist} />)}
          </div>
        </section>
      ) : null}

      {!data?.songs.length && !data?.albums.length && !data?.artists.length && (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-white/60">
          No content found for this artist.
        </div>
      )}
    </div>
  );
}
