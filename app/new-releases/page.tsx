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

export default async function NewReleasesPage() {
  const data = await getNewReleases();
  const sections: HomeSection[] = data?.sections ?? [];
  const albums: Album[] = data?.albums ?? [];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8">
      <section className="rounded-[2rem] bg-[var(--color-surface)] p-6">
        <p className="text-sm text-white/50">Fresh drops</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">New Releases</h1>
      </section>

      {sections.length === 0 && albums.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-white/60">
          New releases will appear here once the Innertube connection is active.
        </div>
      ) : (
        <>
          {/* Render top-level albums if available */}
          {albums.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xl font-semibold text-white">Albums</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {albums.map((album) => (
                  <AlbumCard key={album.id} album={album} />
                ))}
              </div>
            </section>
          )}
          {/* Render sections */}
          {sections.map((section, i) => {
            const songs = section.items.filter((item): item is Song => "videoId" in item);
            const sectionAlbums = section.items.filter((item): item is Album => !("videoId" in item) && !("name" in item) && "id" in item && item.id.startsWith("MPRE"));
            const playlists = section.items.filter((item): item is Playlist => !("videoId" in item) && !("name" in item) && "id" in item && !item.id.startsWith("MPRE"));

            return (
              <section key={i} className="space-y-4">
                <h2 className="text-xl font-semibold text-white">{section.title}</h2>
                {songs.length > 0 && (
                  <div className="space-y-2">
                    {songs.map((song) => (
                      <SongCard key={song.videoId} song={song} queue={songs} />
                    ))}
                  </div>
                )}
                {sectionAlbums.length > 0 && (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {sectionAlbums.map((album) => (
                      <AlbumCard key={album.id} album={album} />
                    ))}
                  </div>
                )}
                {playlists.length > 0 && (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {playlists.map((playlist) => (
                      <PlaylistCard key={playlist.id} playlist={playlist} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
