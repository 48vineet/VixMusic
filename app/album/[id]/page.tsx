import { SongCard } from "@/components/cards/song-card";
import { CoverHeader, EmptyState, Page } from "@/components/layout/page";
import type { Song } from "@/lib/models/types";
import { createInnerTube, parseBrowseResponse } from "@/lib/innertube";
import { Reveal } from "@/components/ui/reveal";

interface AlbumData {
  title: string;
  subtitle?: string;
  artistName?: string;
  artistId?: string;
  thumbnailUrl?: string;
  songs: Song[];
}

async function getAlbumData(id: string): Promise<AlbumData | null> {
  try {
    const innertube = await createInnerTube();
    const response = await innertube.browse(id);
    const data = parseBrowseResponse(response);
    return {
      title: data.metadata?.title ?? "Album",
      subtitle: data.metadata?.subtitle,
      artistName: data.metadata?.artistName,
      artistId: data.metadata?.artistId,
      thumbnailUrl: data.metadata?.thumbnailUrl,
      songs: data.songs ?? [],
    };
  } catch {
    return null;
  }
}

export default async function AlbumPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getAlbumData(id);

  return (
    <Page>
      <CoverHeader eyebrow="Album" title={data?.title ?? "Album"} image={data?.thumbnailUrl}>
        {data?.artistName && <p className="text-base font-medium text-white/80">{data.artistName}</p>}
        {data?.subtitle && <p className="text-sm text-white/60">{data.subtitle}</p>}
      </CoverHeader>
      {data?.songs.length ? (
        <section className="-mx-2 space-y-1">
          {data.songs.map((song) => (
            <Reveal key={song.videoId} stagger={0}><SongCard song={song} queue={data.songs} /></Reveal>
          ))}
        </section>
      ) : (
        <EmptyState title="No tracks found">This album is empty or not available right now.</EmptyState>
      )}
    </Page>
  );
}
