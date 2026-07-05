import { SongCard } from "@/components/cards/song-card";
import { AlbumCard } from "@/components/cards/album-card";
import { ArtistCard } from "@/components/cards/artist-card";
import { PlaylistCard } from "@/components/cards/playlist-card";
import type { Album, Artist, Playlist, SearchResult, Song } from "@/lib/models/types";
import { getBaseUrl } from "@/lib/server";

async function getSearchResults(query: string) {
  const baseUrl = await getBaseUrl();
  const response = await fetch(
    `${baseUrl}/api/innertube/search?q=${encodeURIComponent(query)}`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    return null;
  }

  return (await response.json()) as SearchResult;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-white/40">
      {children}
    </h2>
  );
}

function GridSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-5">
      <SectionLabel>{title}</SectionLabel>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{children}</div>
    </section>
  );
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
    <div className="mx-auto flex max-w-7xl flex-col gap-12 px-1 py-2">
      {/* Header — typographic, no heavy box */}
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">Search</p>
        <h1 className="text-4xl font-semibold tracking-tight text-white">
          {q ? (
            <>
              Results for <span className="text-white/60">“{q}”</span>
            </>
          ) : (
            "Find your next track"
          )}
        </h1>
      </header>

      {/* No query yet */}
      {!q && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-16 text-center">
          <p className="text-sm font-medium text-white/70">Search YouTube Music</p>
          <p className="text-sm text-white/40">
            Enter a song, album, artist, or playlist to get started.
          </p>
        </div>
      )}

      {/* Query with no results */}
      {q && !hasResults && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-16 text-center">
          <p className="text-sm font-medium text-white/70">No matches found</p>
          <p className="text-sm text-white/40">
            Try a different spelling or a broader search term.
          </p>
        </div>
      )}

      {/* Results */}
      {hasResults && results && (
        <div className="flex flex-col gap-12">
          {results.songs.length > 0 && (
            <section className="space-y-4">
              <SectionLabel>Songs</SectionLabel>
              <div className="space-y-2">
                {results.songs.map((song: Song) => (
                  <SongCard key={song.videoId} song={song} queue={results.songs} />
                ))}
              </div>
            </section>
          )}

          {results.albums.length > 0 && (
            <GridSection title="Albums">
              {results.albums.map((album: Album) => (
                <AlbumCard key={album.id} album={album} />
              ))}
            </GridSection>
          )}

          {results.artists.length > 0 && (
            <GridSection title="Artists">
              {results.artists.map((artist: Artist) => (
                <ArtistCard key={artist.id ?? artist.name} artist={artist} />
              ))}
            </GridSection>
          )}

          {results.playlists.length > 0 && (
            <GridSection title="Playlists">
              {results.playlists.map((playlist: Playlist) => (
                <PlaylistCard key={playlist.id} playlist={playlist} />
              ))}
            </GridSection>
          )}
        </div>
      )}
    </div>
  );
}
