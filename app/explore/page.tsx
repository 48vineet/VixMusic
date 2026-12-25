import { EmptyState, FeedSection, Page, PageHeader } from "@/components/layout/page";
import type { HomeSection } from "@/lib/models/types";
import { createInnerTube, parseBrowseResponse } from "@/lib/innertube";

async function getExplorePage(browseId?: string, params?: string) {
  try {
    const innertube = await createInnerTube();
    const response = await innertube.browse(browseId ?? "FEmusic_explore", params);
    return parseBrowseResponse(response);
  } catch {
    return null;
  }
}

function isTrending(section: HomeSection) {
  return (section.title ?? "").toLowerCase().includes("trend");
}
function isNewAlbums(section: HomeSection) {
  const t = (section.title ?? "").toLowerCase();
  return t.includes("new") && t.includes("album");
}

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ browseId?: string; params?: string; title?: string }>;
}) {
  const { browseId, params, title } = await searchParams;
  const data = await getExplorePage(browseId, params);
  const sections: HomeSection[] = data?.sections ?? [];

  const trending = sections.filter(isTrending);
  const newAlbums = sections.filter(isNewAlbums);
  const middle = sections.filter((s) => !isTrending(s) && !isNewAlbums(s));

  return (
    <Page>
      {/* Moods open here too, under their own name */}
      <PageHeader eyebrow={browseId && title ? "Moods & Genres" : "Discover"} title={(browseId && title) || "Explore"} />
      {sections.length === 0 ? (
        <EmptyState title="Nothing to explore yet">YouTube Music did not answer. Try again in a moment.</EmptyState>
      ) : (
        [...trending, ...middle, ...newAlbums].map((section, i) => (
          <FeedSection key={`${section.title}-${i}`} section={section} maxSongs={10} />
        ))
      )}
    </Page>
  );
}
