import { unstable_cache } from "next/cache";

import { MoodWall } from "@/components/moods/mood-wall";
import type { Playlist } from "@/lib/models/types";
import { createInnerTube, parseBrowseResponse } from "@/lib/innertube";
import { EmptyState, Page, PageHeader } from "@/components/layout/page";

async function getMoodsPage() {
  try {
    const innertube = await createInnerTube();
    const response = await innertube.browse("FEmusic_moods_and_genres");
    return parseBrowseResponse(response);
  } catch {
    return null;
  }
}

const COVER_SIZE = 544;
/** Moods share playlists, so each brings several covers to find one that no other mood shows. */
const COVERS_PER_MOOD = 12;
/** Playlists whose cover is only a color blend, which looks like a blurry photo on the wall. */
const PLAIN_COVERS = ["pump-up pop"];
const LOOKUPS_AT_ONCE = 12;

/** Covers of a mood's own YouTube Music playlists. Kept for a day, as every mood is a request of its own. */
const getCovers = unstable_cache(
  async (id: string, params?: string) => {
    const innertube = await createInnerTube();
    const { sections = [] } = parseBrowseResponse(await innertube.browse(id, params));
    const items = sections
      .flatMap((section) => section.items)
      .filter((item) => !("title" in item && PLAIN_COVERS.includes(item.title.toLowerCase())));
    // Playlist covers are made for the mood; songs fill in where there are none
    const covers = [...items.filter((item) => !("videoId" in item)), ...items].flatMap(({ thumbnailUrl }) =>
      // These can be asked for in any size
      thumbnailUrl?.includes("googleusercontent.com") ? thumbnailUrl.replace(/=w\d+-h\d+/, `=w${COVER_SIZE}-h${COVER_SIZE}`) : [],
    );
    // Not kept when empty, so it is looked up again next time
    if (!covers.length) throw new Error("No covers");
    return [...new Set(covers)].slice(0, COVERS_PER_MOOD);
  },
  ["mood-covers", String(COVER_SIZE), ...PLAIN_COVERS],
  { revalidate: 60 * 60 * 24 },
);

/** One promise for each mood, so every cover can show as soon as it is found. */
function getMoodCovers(moods: Playlist[]) {
  const lanes: Promise<unknown>[] = Array.from({ length: LOOKUPS_AT_ONCE }, () => Promise.resolve());
  return moods.map((mood, i) => {
    const covers = lanes[i % LOOKUPS_AT_ONCE].then(() => getCovers(mood.id, mood.params)).catch((): string[] => []);
    lanes[i % LOOKUPS_AT_ONCE] = covers;
    return covers;
  });
}

const MOOD_COLORS = [
  "#E8115B",
  "#148A08",
  "#BC4639",
  "#8D67AB",
  "#1E3264",
  "#777777",
  "#AF2896",
  "#D84000",
  "#006450",
  "#8C1932",
  "#503750",
  "#0D73EC",
];

export default async function MoodsPage() {
  const data = await getMoodsPage();
  const moods: Playlist[] = data?.playlists ?? [];

  if (!moods.length) {
    return (
      <Page>
        <PageHeader eyebrow="Browse by vibe" title="Moods & Genres" />
        <EmptyState title="No categories found">YouTube Music did not answer. Try again in a moment.</EmptyState>
      </Page>
    );
  }

  const items = moods.map((mood, i) => ({
    title: mood.title,
    color: MOOD_COLORS[i % MOOD_COLORS.length],
    href: `/explore?${new URLSearchParams({ browseId: mood.id, ...(mood.params && { params: mood.params }), title: mood.title })}`,
  }));

  return (
    // Exactly one screen, edge to edge (undoing main's padding), so scrolling moves the wall and not the page
    <div className="page-bleed -mb-28 -mt-6 h-[calc(100dvh-60px)] [--dw-fade-from:104px] [--dw-fade-to:170px] [--dw-glass-to:270px] md:-mt-[96px] md:h-[calc(100dvh-1rem)] md:[--dw-fade-from:190px] md:[--dw-fade-to:275px] md:[--dw-glass-to:420px] md:[--dw-inset:var(--page-l)]">
      {/* Not awaited: the wall shows first and the covers follow */}
      <MoodWall moods={items} covers={getMoodCovers(moods)}>
        {/* Over the hidden part of the wall, so nothing invisible can be clicked there */}
        <div className="page-gutters absolute inset-x-0 top-0 h-[var(--dw-fade-from)] pt-6 md:pt-[96px]">
          <Page><PageHeader eyebrow="Browse by vibe" title="Moods & Genres" /></Page>
        </div>
      </MoodWall>
    </div>
  );
}
