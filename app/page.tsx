import { AlbumCard } from "@/components/cards/album-card";
import { ArtistCard } from "@/components/cards/artist-card";
import { PlaylistCard } from "@/components/cards/playlist-card";
import { SongCard } from "@/components/cards/song-card";
import type { Album, Artist, Playlist, Song } from "@/lib/models/types";
import { getBaseUrl } from "@/lib/server";

async function getBrowseData() {
  const baseUrl = await getBaseUrl();
  const response = await fetch(`${baseUrl}/api/innertube/browse`, {
    cache: "no-store",
  });

  if (!response.ok) {
    return null;
  }

  return (await response.json()) as {
    sections: Array<{ title: string; items: Array<Song | Album | Artist | Playlist> }>;
    songs: Song[];
  };
}

function SectionGrid({ title, items }: { title: string; items: Array<Song | Album | Artist | Playlist> }) {
  const songs = items.filter((entry): entry is Song => "videoId" in entry);

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-white">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((item) => {
          if ("videoId" in item) {
            return <SongCard key={item.videoId} song={item} queue={songs} />;
          }
          if ("name" in item) {
            return <ArtistCard key={item.id ?? item.name} artist={item} />;
          }
          if (item.id.startsWith("MPRE")) {
            return <AlbumCard key={item.id} album={item as Album} />;
          }
          return <PlaylistCard key={item.id} playlist={item as Playlist} />;
        })}
      </div>
    </section>
  );
}

export default async function Home() {
  const data = await getBrowseData();

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8">
      <section className="rounded-[2rem] bg-[var(--color-surface)] p-6">
        <p className="text-sm uppercase tracking-[0.3em] text-[var(--color-accent-soft)]">ArchiveTune Web</p>
        <h1 className="mt-3 text-4xl font-semibold text-white">Home</h1>
      </section>

      {data?.sections?.length ? (
        data.sections.map((section) => <SectionGrid key={section.title} title={section.title} items={section.items} />)
      ) : (
        <section className="rounded-[2rem] border border-white/10 bg-white/5 p-6 text-white/70">
          YouTube Music feed unavailable — use Search to find tracks.
        </section>
      )}
    </div>
  );
}
