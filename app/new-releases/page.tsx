import { getBaseUrl } from "@/lib/server";
import { SongCard } from "@/components/cards/song-card";
import { AlbumCard } from "@/components/cards/album-card";
import { PlaylistCard } from "@/components/cards/playlist-card";
import type { Song, Album, Playlist, HomeSection } from "@/lib/models/types";

async function getNewReleases() {
  const baseUrl = await getBaseUrl();
  const response = await fetch(
    `${baseUrl}/api/innertube/browse?browseId=FEmusic_new_releases_albums`,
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

function Grid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-x-5 gap-y-8 lg:grid-cols-3 xl:grid-cols-4">
      {children}
    </div>
  );
}

export default async function NewReleasesPage() {
  const data = await getNewReleases();
  const sections: HomeSection[] = data?.sections ?? [];
  const topAlbums: Album[] = data?.albums ?? [];

  const isEmpty = sections.length === 0 && topAlbums.length === 0;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-16 px-4 py-8">
      {/* Header — clean, minimal, typographic */}
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">Fresh drops</p>
        <h1 className="text-5xl font-bold tracking-tight text-white">New Releases</h1>
      </header>

      {isEmpty ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-20 text-center">
          <p className="text-sm font-medium text-white/70">No new releases yet</p>
          <p className="text-sm text-white/40">
            Fresh content will appear here once the Innertube connection is active.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-16">
          {/* Render top-level albums if available */}
          {topAlbums.length > 0 && (
            <section className="space-y-6">
              <SectionLabel>New Albums</SectionLabel>
              <Grid>
                {topAlbums.map((album) => (
                  <AlbumCard key={album.id} album={album} />
                ))}
              </Grid>
            </section>
          )}

          {/* Render sections */}
          {sections.map((section, i) => {
            const songs = section.items.filter((item): item is Song => "videoId" in item);
            const albums = section.items.filter(
              (item): item is Album =>
                !("videoId" in item) &&
                !("name" in item) &&
                "id" in item &&
                item.id.startsWith("MPRE")
            );
            const playlists = section.items.filter(
              (item): item is Playlist =>
                !("videoId" in item) &&
                !("name" in item) &&
                "id" in item &&
                !item.id.startsWith("MPRE")
            );

            return (
              <section key={i} className="space-y-6">
                <SectionLabel>{section.title}</SectionLabel>

                {songs.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    {songs.map((song) => (
                      <SongCard key={song.videoId} song={song} queue={songs} />
                    ))}
                  </div>
                )}

                {albums.length > 0 && (
                  <Grid>
                    {albums.map((album) => (
                      <AlbumCard key={album.id} album={album} />
                    ))}
                  </Grid>
                )}

                {playlists.length > 0 && (
                  <Grid>
                    {playlists.map((playlist) => (
                      <PlaylistCard key={playlist.id} playlist={playlist} />
                    ))}
                  </Grid>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
