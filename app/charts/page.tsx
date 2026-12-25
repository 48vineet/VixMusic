import { EmptyState, FeedSection, Page, PageHeader } from "@/components/layout/page";
import type { HomeSection } from "@/lib/models/types";
import { createInnerTube, parseBrowseResponse } from "@/lib/innertube";

async function getChartsPage() {
  try {
    const innertube = await createInnerTube();
    const response = await innertube.browse("FEmusic_charts");
    return parseBrowseResponse(response);
  } catch {
    return null;
  }
}

export default async function ChartsPage() {
  const data = await getChartsPage();
  const sections: HomeSection[] = data?.sections ?? [];

  return (
    <Page>
      <PageHeader eyebrow="Trending" title="Charts" />
      {sections.length === 0 ? (
        <EmptyState title="No charts found">YouTube Music did not answer. Try again in a moment.</EmptyState>
      ) : (
        sections.map((section, i) => <FeedSection key={i} section={section} ranked maxSongs={20} />)
      )}
    </Page>
  );
}
