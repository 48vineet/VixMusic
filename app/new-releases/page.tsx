import { CardGrid, EmptyState, FeedSection, Page, PageHeader, PageSection } from "@/components/layout/page";
import type { Album, HomeSection } from "@/lib/models/types";
import { createInnerTube, parseBrowseResponse } from "@/lib/innertube";

async function getNewReleases() {
  try {
    const innertube = await createInnerTube();
    const response = await innertube.browse("FEmusic_new_releases_albums");
    return parseBrowseResponse(response);
  } catch {
    return null;
  }
}

export default async function NewReleasesPage() {
  const data = await getNewReleases();
  const sections: HomeSection[] = data?.sections ?? [];
  const topAlbums: Album[] = data?.albums ?? [];

  const isEmpty = sections.length === 0 && topAlbums.length === 0;

  return (
    <Page>
      <PageHeader eyebrow="Fresh drops" title="New Releases" />
      {isEmpty && <EmptyState title="No new releases yet">YouTube Music did not answer. Try again in a moment.</EmptyState>}
      {/* The sections hold the same albums as the plain list, so only one of them is shown */}
      {sections.length > 0
        ? sections.map((section, i) => <FeedSection key={i} section={{ ...section, title: section.title || "New albums" }} layout="grid" />)
        : topAlbums.length > 0 && <PageSection title="New albums"><CardGrid items={topAlbums} /></PageSection>}
    </Page>
  );
}
