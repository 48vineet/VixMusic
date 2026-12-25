import type { ReactNode } from "react";

import { AlbumCard, ArtistCard, PlaylistCard, SongCard } from "@/components/cards/song-card";
import { Reveal } from "@/components/ui/reveal";
import { Thumbnail } from "@/components/ui/thumbnail";
import type { Album, Artist, HomeSection, Playlist, Song } from "@/lib/models/types";

/** The frame of every page except home: same left line as the home shelves, same spacing. */
export function Page({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-w-0 flex-col gap-10 px-5 pt-2 md:gap-12 md:px-6 md:pt-4">{children}</div>
  );
}

const TITLE = "text-balance break-words text-4xl font-bold tracking-tight text-white md:text-5xl";
const EYEBROW = "text-xs font-semibold uppercase tracking-[0.2em] text-white/55";

export function PageHeader({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children?: ReactNode }) {
  return (
    <Reveal as="header" className="flex flex-col gap-2">
      <p className={EYEBROW}>{eyebrow}</p>
      <h1 className={TITLE}>{title}</h1>
      {children}
    </Reveal>
  );
}

/** Header of an album, artist or playlist, lit by the colors of its cover. */
export function CoverHeader({ eyebrow, title, image, round = false, children }: {
  eyebrow: string;
  title: string;
  image?: string;
  round?: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      {image && (
        // Reaches the edges of the page and up behind the search bar, then fades out
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-[calc(var(--page-l)*-1)] right-[calc(var(--page-r)*-1)] -z-10 h-[34rem] overflow-hidden opacity-45 [mask-image:linear-gradient(to_bottom,black_25%,transparent)] md:-top-24"
        >
          <Thumbnail src={image} alt="" className="h-full w-full scale-125 object-cover blur-[72px] saturate-150" />
        </div>
      )}
      <Reveal as="header" className="flex flex-col gap-6 md:flex-row md:items-end md:gap-8">
        {image && (
          <div className={`aspect-square w-44 shrink-0 overflow-hidden shadow-[0_24px_60px_-16px_rgba(0,0,0,0.7)] md:w-56 ${round ? "rounded-full" : "rounded-[20px]"}`}>
            <Thumbnail src={image} alt={title} className="h-full w-full object-cover" />
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-2 md:pb-2">
          <p className={EYEBROW}>{eyebrow}</p>
          <h1 className={TITLE}>{title}</h1>
          {children}
        </div>
      </Reveal>
    </>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="truncate text-[16px] font-semibold tracking-tight text-white/90">{children}</h2>;
}

export function PageSection({ title, children }: { title?: ReactNode; children: ReactNode }) {
  return (
    <Reveal as="section" className="min-w-0 space-y-3">
      {title && <SectionTitle>{title}</SectionTitle>}
      {children}
    </Reveal>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <Reveal className="flex flex-col items-center gap-2 px-6 py-20 text-center">
      <p className="text-base font-semibold text-white/85">{title}</p>
      <div className="flex max-w-md flex-col items-center gap-4 text-sm text-white/55">{children}</div>
    </Reveal>
  );
}

/** Songs in two columns where there is room. Rows pad their hover area, so the list shifts out to line up the covers. */
export function SongGrid({ songs, queue, ranked = false }: { songs: Song[]; queue?: Song[]; ranked?: boolean }) {
  return (
    <div className="@container -mx-2">
      <div className="grid grid-cols-1 gap-x-8 gap-y-1 @4xl:grid-cols-2">
        {songs.map((song, i) => (
          <div key={song.videoId} className="flex min-w-0 items-center gap-2">
            {ranked && <span className="w-8 shrink-0 text-right text-sm font-bold tabular-nums text-white/45">{i + 1}</span>}
            <div className="min-w-0 flex-1"><SongCard song={song} queue={queue} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

type Collection = Album | Artist | Playlist;

function CollectionCard({ item }: { item: Collection }) {
  if ("name" in item) return <ArtistCard artist={item} />;
  if (item.id.startsWith("MPRE")) return <AlbumCard album={item} />;
  return <PlaylistCard playlist={item} />;
}

const keyOf = (item: Collection, index: number) => `${("name" in item ? item.id ?? item.name : item.id)}-${index}`;

/** One row that scrolls sideways to the edges of the page. */
export function CardShelf({ items }: { items: Collection[] }) {
  return (
    <div className="-mx-[var(--page-in)]">
      {/* Cards pad their hover area by 10px, so the row starts that much earlier to line up the covers */}
      <div className="page-bleed flex gap-1 overflow-x-auto pl-[calc(var(--page-l)+var(--page-in)-10px)] pr-[calc(var(--page-r)+var(--page-in)-10px)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((item, i) => (
          <div key={keyOf(item, i)} className="w-[min(54vw,236px)] shrink-0 md:w-[min(16vw,226px)]"><CollectionCard item={item} /></div>
        ))}
      </div>
    </div>
  );
}

export function CardGrid({ items }: { items: Collection[] }) {
  return (
    <div className="-mx-2.5 grid grid-cols-2 gap-x-1 gap-y-4 sm:grid-cols-[repeat(auto-fill,minmax(190px,1fr))]">
      {items.map((item, i) => <CollectionCard key={keyOf(item, i)} item={item} />)}
    </div>
  );
}

/** A section from YouTube with whatever it holds: songs, albums, artists or playlists. */
export function FeedSection({ section, layout = "shelf", ranked = false, maxSongs }: {
  section: HomeSection;
  layout?: "shelf" | "grid";
  ranked?: boolean;
  maxSongs?: number;
}) {
  const songs = section.items.filter((item): item is Song => "videoId" in item);
  // "FEmusic" items are YouTube's own menu links (Charts, Moods, ...), which the sidebar has
  const collections = section.items.filter(
    (item): item is Collection => !("videoId" in item) && !item.id?.startsWith("FEmusic"),
  );
  if (!songs.length && !collections.length) return null;
  const Cards = layout === "grid" ? CardGrid : CardShelf;
  return (
    <PageSection title={section.title}>
      {songs.length > 0 && <SongGrid songs={songs.slice(0, maxSongs)} queue={songs} ranked={ranked} />}
      {collections.length > 0 && <Cards items={collections} />}
    </PageSection>
  );
}
