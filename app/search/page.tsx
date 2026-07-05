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

function GridSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-white">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{children}</div>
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

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8">
      <section className="rounded-[2rem] bg-[var(--color-surface)] p-6">
        <p className="text-sm text-white/50">Search</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">{q ? `Results for “${q}”` : "Find your next track"}</h1>
      </section>
      {results ? (
        <>
          {results.songs.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xl font-semibold text-white">Songs</h2>
              <div className="space-y-3">
                {results.songs.map((song: Song) => (
                  <SongCard key={song.videoId} song={song} queue={results.songs} />
                ))}
              </div>
            </section>
          )}
          {results.albums.length > 0 && (
            <GridSection title="Albums">
              {results.albums.map((album: Album) => <AlbumCard key={album.id} album={album} />)}
            </GridSection>
          )}
          {results.artists.length > 0 && (
            <GridSection title="Artists">
              {results.artists.map((artist: Artist) => <ArtistCard key={artist.id ?? artist.name} artist={artist} />)}
            </GridSection>
          )}
          {results.playlists.length > 0 && (
            <GridSection title="Playlists">
              {results.playlists.map((playlist: Playlist) => <PlaylistCard key={playlist.id} playlist={playlist} />)}
            </GridSection>
          )}
        </>
      ) : (
        <div className="rounded-[2rem] border border-white/10 bg-white/5 p-6 text-white/60">
          Enter a search term to query YouTube Music.
        </div>
      )}
    </div>
  );
}
