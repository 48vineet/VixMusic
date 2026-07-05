import { getBaseUrl } from "@/lib/server";
import { SongCard } from "@/components/cards/song-card";
import { AlbumCard } from "@/components/cards/album-card";
import { ArtistCard } from "@/components/cards/artist-card";
import { PlaylistCard } from "@/components/cards/playlist-card";
import type { Song, Album, Artist, Playlist, HomeSection } from "@/lib/models/types";

async function getChartsPage() {
  const baseUrl = await getBaseUrl();
  const response = await fetch(
    `${baseUrl}/api/innertube/browse?browseId=FEmusic_charts`,
    { cache: "no-store" },
  );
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

// Horizontal scrolling row — Enlarged fixed-width cards, hidden scrollbar, scroll-snap.
function Row({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-1 flex snap-x snap-mandatory gap-6 overflow-x-auto px-1 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {children}
    </div>
  );
}

function RowItem({ children }: { children: React.ReactNode }) {
  // Increased width from w-44 to w-60 for a much more prominent look
  return <div className="w-52 shrink-0 snap-start sm:w-60">{children}</div>;
}

function SectionGrid({ section }: { section: HomeSection }) {
  const songs = section.items.filter((item): item is Song => "videoId" in item);
  const albums = section.items.filter((item): item is Album => !("videoId" in item) && !("name" in item) && "id" in item && item.id.startsWith("MPRE"));
  const artists = section.items.filter((item): item is Artist => "name" in item && !("videoId" in item));
  const playlists = section.items.filter((item): item is Playlist => !("videoId" in item) && !("name" in item) && "id" in item && !item.id.startsWith("MPRE"));

  return (
    <section className="space-y-6">
      <SectionLabel>{section.title}</SectionLabel>

      {/* Ranked song list — large bold numbers for chart context */}
      {songs.length > 0 && (
        <div className="space-y-3">
          {songs.slice(0, 20).map((song, i) => (
            <div key={song.videoId} className="flex items-center gap-5">
              <span className="w-8 shrink-0 text-right text-base font-bold tabular-nums text-white/20">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <SongCard song={song} queue={songs} />
              </div>
            </div>
          ))}
        </div>
      )}

      {albums.length > 0 && (
        <Row>
          {albums.map((album) => (
            <RowItem key={album.id}>
              <AlbumCard album={album} />
            </RowItem>
          ))}
        </Row>
      )}

      {artists.length > 0 && (
        <Row>
          {artists.map((artist) => (
            <RowItem key={artist.id ?? artist.name}>
              <ArtistCard artist={artist} />
            </RowItem>
          ))}
        </Row>
      )}

      {playlists.length > 0 && (
        <Row>
          {playlists.map((playlist) => (
            <RowItem key={playlist.id}>
              <PlaylistCard playlist={playlist} />
            </RowItem>
          ))}
        </Row>
      )}
    </section>
  );
}

export default async function ChartsPage() {
  const data = await getChartsPage();
  const sections: HomeSection[] = data?.sections ?? [];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-16 px-2 py-4">
      {/* Header — clean, minimal, typographic */}
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">Trending</p>
        <h1 className="text-5xl font-bold tracking-tight text-white">Charts</h1>
      </header>

      {sections.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-20 text-center">
          <p className="text-sm font-medium text-white/70">No charts found</p>
          <p className="text-sm text-white/40">
            Charts will appear here once the Innertube connection is active.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-16">
          {sections.map((section, i) => (
            <SectionGrid key={i} section={section} />
          ))}
        </div>
      )}
    </div>
  );
}
