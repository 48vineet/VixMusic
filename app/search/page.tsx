import { CardGrid, EmptyState, Page, PageHeader, PageSection, SongGrid } from "@/components/layout/page";
import type { SearchResult } from "@/lib/models/types";
import { createInnerTube, parseSearchResponse } from "@/lib/innertube";

async function getSearchResults(query: string): Promise<SearchResult | null> {
  try {
    const innertube = await createInnerTube();
    const response = await innertube.search(query);
    return parseSearchResponse(response);
  } catch {
    return null;
  }
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const results = q ? await getSearchResults(q) : null;

  const hasResults =
    !!results &&
    (results.songs.length > 0 ||
      results.albums.length > 0 ||
      results.artists.length > 0 ||
      results.playlists.length > 0);

  return (
    <Page>
      <PageHeader
        eyebrow="Search"
        title={q ? <>Results for <span className="text-white/60">&ldquo;{q}&rdquo;</span></> : "Find your next track"}
      />
      {!q && <EmptyState title="Search music">Enter a song, album, artist, or playlist to get started.</EmptyState>}
      {q && !hasResults && <EmptyState title="No matches found">Try a different spelling or a broader search term.</EmptyState>}
      {results && results.songs.length > 0 && <PageSection title="Songs"><SongGrid songs={results.songs} /></PageSection>}
      {results && results.albums.length > 0 && <PageSection title="Albums"><CardGrid items={results.albums} /></PageSection>}
      {results && results.artists.length > 0 && <PageSection title="Artists"><CardGrid items={results.artists} /></PageSection>}
      {results && results.playlists.length > 0 && <PageSection title="Playlists"><CardGrid items={results.playlists} /></PageSection>}
    </Page>
  );
}
