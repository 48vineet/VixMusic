import { SongCard } from "@/components/cards/song-card";
import { CoverHeader, EmptyState, Page } from "@/components/layout/page";
import type { Song } from "@/lib/models/types";
import { createInnerTube, parseBrowseResponse } from "@/lib/innertube";
import { Reveal } from "@/components/ui/reveal";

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
    <Page>
      <CoverHeader eyebrow="Playlist" title={data?.title ?? "Playlist"} image={data?.thumbnailUrl}>
        {data?.subtitle && <p className="text-sm text-white/60">{data.subtitle}</p>}
      </CoverHeader>
      {data?.songs.length ? (
        <section className="-mx-2 space-y-1">
          {data.songs.map((song) => (
            <Reveal key={song.videoId} stagger={0}><SongCard song={song} queue={data.songs} /></Reveal>
          ))}
        </section>
      ) : (
        <EmptyState title="No tracks found">This playlist is empty or not available right now.</EmptyState>
      )}
    </Page>
  );
}
