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

function SectionGrid({ section }: { section: HomeSection }) {
  const songs = section.items.filter((item): item is Song => "videoId" in item);
  const albums = section.items.filter((item): item is Album => !("videoId" in item) && !("name" in item) && "id" in item && item.id.startsWith("MPRE"));
  const artists = section.items.filter((item): item is Artist => "name" in item && !("videoId" in item));
  const playlists = section.items.filter((item): item is Playlist => !("videoId" in item) && !("name" in item) && "id" in item && !item.id.startsWith("MPRE"));

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-white">{section.title}</h2>
      {songs.length > 0 && (
        <div className="space-y-2">
          {songs.slice(0, 20).map((song) => (
            <SongCard key={song.videoId} song={song} queue={songs} />
          ))}
        </div>
      )}
      {albums.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {albums.map((album) => (
            <AlbumCard key={album.id} album={album} />
          ))}
        </div>
      )}
      {artists.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {artists.map((artist) => (
            <ArtistCard key={artist.id ?? artist.name} artist={artist} />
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
}

export default async function ChartsPage() {
  const data = await getChartsPage();
  const sections: HomeSection[] = data?.sections ?? [];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8">
      <section className="rounded-[2rem] bg-[var(--color-surface)] p-6">
        <p className="text-sm text-white/50">Trending</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Charts</h1>
      </section>

      {sections.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-white/60">
          Charts will appear here once the Innertube connection is active.
        </div>
      ) : (
        sections.map((section, i) => (
          <SectionGrid key={i} section={section} />
        ))
      )}
    </div>
  );
}
