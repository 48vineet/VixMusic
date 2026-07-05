import { SongCard } from "@/components/cards/song-card";
import type { Song } from "@/lib/models/types";
import { createInnerTube, parseBrowseResponse } from "@/lib/innertube";

interface PlaylistData {
  title: string;
  subtitle?: string;
  thumbnailUrl?: string;
  songs: Song[];
}

async function getPlaylistData(id: string, params?: string): Promise<PlaylistData | null> {
  try {
    const innertube = await createInnerTube();

    // Ensure VL prefix for browse
    const browseId = id.startsWith("VL") ? id : `VL${id}`;
    const response = await innertube.browse(browseId, params);
    const data = parseBrowseResponse(response);

    if (data.songs?.length || data.metadata?.title) {
      return {
        title: data.metadata?.title ?? "Playlist",
        subtitle: data.metadata?.subtitle,
        thumbnailUrl: data.metadata?.thumbnailUrl,
        songs: data.songs ?? [],
      };
    }

    // Retry without VL prefix
    if (browseId !== id) {
      const retryResponse = await innertube.browse(id, params);
      const retryData = parseBrowseResponse(retryResponse);
      return {
        title: retryData.metadata?.title ?? "Playlist",
        subtitle: retryData.metadata?.subtitle,
        thumbnailUrl: retryData.metadata?.thumbnailUrl,
        songs: retryData.songs ?? [],
      };
    }

    return {
      title: data.metadata?.title ?? "Playlist",
      subtitle: data.metadata?.subtitle,
      thumbnailUrl: data.metadata?.thumbnailUrl,
      songs: [],
    };
  } catch {
    return null;
  }
}

export default async function PlaylistPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ params?: string }>;
}) {
  const { id } = await params;
  const { params: browseParams } = await searchParams;
  const data = await getPlaylistData(id, browseParams);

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
          <p className="text-sm text-white/50">Playlist</p>
          <h1 className="mt-2 text-4xl font-semibold text-white">{data?.title ?? "Playlist"}</h1>
          {data?.subtitle && <p className="mt-2 text-white/60">{data.subtitle}</p>}
        </div>
      </section>
      <section className="space-y-3">
        {data?.songs.length ? (
          data.songs.map((song) => <SongCard key={song.videoId} song={song} queue={data.songs} />)
        ) : (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-white/60">
            No tracks found for this playlist.
          </div>
        )}
      </section>
    </div>
  );
}
