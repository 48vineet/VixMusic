import { CardShelf, CoverHeader, EmptyState, Page, PageSection, SongGrid } from "@/components/layout/page";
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
    <Page>
      <CoverHeader eyebrow="Artist" title={data?.name ?? "Artist"} image={data?.thumbnailUrl} round>
        {data?.description && <p className="line-clamp-3 max-w-2xl text-sm text-white/65">{data.description}</p>}
      </CoverHeader>
      {data && data.songs.length > 0 && (
        <PageSection title="Top songs"><SongGrid songs={data.songs.slice(0, 10)} queue={data.songs} /></PageSection>
      )}
      {data && data.albums.length > 0 && <PageSection title="Albums"><CardShelf items={data.albums} /></PageSection>}
      {data && data.artists.length > 0 && <PageSection title="Related artists"><CardShelf items={data.artists} /></PageSection>}
      {!data?.songs.length && !data?.albums.length && !data?.artists.length && (
        <EmptyState title="Nothing here yet">No songs or albums were found for this artist.</EmptyState>
      )}
    </Page>
  );
}
