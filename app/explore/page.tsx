import { getBaseUrl } from "@/lib/server";
import { SongCard } from "@/components/cards/song-card";
import { AlbumCard } from "@/components/cards/album-card";
import { ArtistCard } from "@/components/cards/artist-card";
import type { Song, Album, Artist, HomeSection } from "@/lib/models/types";

async function getExplorePage(browseId?: string, params?: string) {
  const baseUrl = await getBaseUrl();
  const url = new URL(`${baseUrl}/api/innertube/browse`);
  url.searchParams.set("browseId", browseId ?? "FEmusic_explore");
  if (params) url.searchParams.set("params", params);

  const response = await fetch(url.toString(), { cache: "no-store" });
  if (!response.ok) return null;
  return response.json();
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-white/40">
      {children}
    </h2>
  );
}

// Horizontal scrolling row — fixed-width cards, hidden scrollbar, scroll-snap.
function Row({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {children}
    </div>
  );
}

function RowItem({ children, featured = false }: { children: React.ReactNode; featured?: boolean }) {
  return (
    <div className={`shrink-0 snap-start ${featured ? "w-48 sm:w-52" : "w-40 sm:w-44"}`}>
      {children}
    </div>
  );
}

// Splits a section's mixed items into the three card types we render.
function splitItems(section: HomeSection) {
  const songs = section.items.filter((item): item is Song => "videoId" in item);
  const albums = section.items.filter(
    (item): item is Album =>
      !("videoId" in item) && !("name" in item) && "id" in item && item.id.startsWith("MPRE"),
  );
  const artists = section.items.filter(
    (item): item is Artist => "name" in item && !("videoId" in item),
  );
  return { songs, albums, artists };
}

// Shared card renderer for both featured and normal sections.
function SectionCards({ section, featured = false }: { section: HomeSection; featured?: boolean }) {
  const { songs, albums, artists } = splitItems(section);

  return (
    <>
      {songs.length > 0 && (
        <div className="space-y-2">
          {songs.slice(0, 10).map((song) => (
            <SongCard key={song.videoId} song={song} queue={songs} />
          ))}
        </div>
      )}

      {albums.length > 0 && (
        <Row>
          {albums.map((album) => (
            <RowItem key={album.id} featured={featured}>
              <AlbumCard album={album} />
            </RowItem>
          ))}
        </Row>
      )}

      {artists.length > 0 && (
        <Row>
          {artists.map((artist) => (
            <RowItem key={artist.id ?? artist.name} featured={featured}>
              <ArtistCard artist={artist} />
            </RowItem>
          ))}
        </Row>
      )}
    </>
  );
}

// Normal section — muted uppercase label.
function SectionGrid({ section }: { section: HomeSection }) {
  return (
    <section className="space-y-5">
      <SectionLabel>{section.title}</SectionLabel>
      <SectionCards section={section} />
    </section>
  );
}

// Featured section — bold heading, larger cards.
function FeaturedSection({ section }: { section: HomeSection }) {
  return (
    <section className="space-y-5">
      <h2 className="text-2xl font-semibold tracking-tight text-white">{section.title}</h2>
      <SectionCards section={section} featured />
    </section>
  );
}

// Title matchers.
function isTrending(section: HomeSection): boolean {
  return (section.title ?? "").toLowerCase().includes("trend");
}

function isNewAlbums(section: HomeSection): boolean {
  const t = (section.title ?? "").toLowerCase();
  return t.includes("new") && t.includes("album");
}

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ browseId?: string; params?: string }>;
}) {
  const { browseId, params } = await searchParams;
  const data = await getExplorePage(browseId, params);
  const sections: HomeSection[] = data?.sections ?? [];

  // Trending first, New albums & singles last, everything else in the middle.
  const trending = sections.filter(isTrending);
  const newAlbums = sections.filter(isNewAlbums);
  const middle = sections.filter((s) => !isTrending(s) && !isNewAlbums(s));

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-12 px-1 py-2">
      {/* Header — typographic, no heavy box */}
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">Discover</p>
        <h1 className="text-4xl font-semibold tracking-tight text-white">Explore</h1>
      </header>

      {sections.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-16 text-center">
          <p className="text-sm font-medium text-white/70">Nothing to explore yet</p>
          <p className="text-sm text-white/40">
            Explore content will appear here once the Innertube connection is active.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-12">
          {/* Trending — first */}
          {trending.map((section, i) => (
            <FeaturedSection key={`trending-${i}`} section={section} />
          ))}

          {/* Everything else — middle */}
          {middle.map((section, i) => (
            <SectionGrid key={`middle-${i}`} section={section} />
          ))}

          {/* New albums & singles — last */}
          {newAlbums.map((section, i) => (
            <FeaturedSection key={`newalbums-${i}`} section={section} />
          ))}
        </div>
      )}
    </div>
  );
}
