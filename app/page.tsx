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
  const hasSongs = songs.length > 0 && songs.length === items.length;

  return (
    <section>
      <h2 className="mb-4 text-lg font-medium text-white/90">{title}</h2>
      <div className={hasSongs
        ? "grid gap-2 sm:grid-cols-2 xl:grid-cols-3"
        : "grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
      }>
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

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default async function Home() {
  const data = await getBrowseData();

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-10">
      {/* Minimal greeting */}
      <section className="pt-2">
        <h1 className="text-2xl font-medium text-white">{getGreeting()}</h1>
      </section>

      {data?.sections?.length ? (
        data.sections.map((section) => <SectionGrid key={section.title} title={section.title} items={section.items} />)
      ) : (
        <section className="rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-5 text-[14px] text-white/50">
          YouTube Music feed unavailable — use Search to find tracks.
        </section>
      )}
    </div>
  );
}
