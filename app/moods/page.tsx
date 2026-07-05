import { getBaseUrl } from "@/lib/server";
import Link from "next/link";
import type { Playlist } from "@/lib/models/types";

async function getMoodsPage() {
  const baseUrl = await getBaseUrl();
  const response = await fetch(
    `${baseUrl}/api/innertube/browse?browseId=FEmusic_moods_and_genres`,
    { cache: "no-store" },
  );
  if (!response.ok) return null;
  return response.json();
}

const MOOD_COLORS = [
  "from-purple-600/30 to-purple-900/20",
  "from-blue-600/30 to-blue-900/20",
  "from-green-600/30 to-green-900/20",
  "from-orange-600/30 to-orange-900/20",
  "from-pink-600/30 to-pink-900/20",
  "from-indigo-600/30 to-indigo-900/20",
  "from-teal-600/30 to-teal-900/20",
  "from-red-600/30 to-red-900/20",
];

export default async function MoodsPage() {
  const data = await getMoodsPage();

  // The playlists array contains musicNavigationButtonRenderer items
  // Each has id (browseId), title, and params
  const moods: Playlist[] = data?.playlists ?? [];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8">
      <section className="rounded-[2rem] bg-[var(--color-surface)] p-6">
        <p className="text-sm text-white/50">Browse by vibe</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Moods & Genres</h1>
      </section>

      {moods.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-white/60">
          Moods & Genres will appear here once the Innertube connection is active.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {moods.map((mood, i) => (
            <Link
              key={`${mood.title}-${i}`}
              href={`/explore?browseId=${encodeURIComponent(mood.id)}${mood.params ? `&params=${encodeURIComponent(mood.params)}` : ""}`}
              className={`rounded-2xl bg-gradient-to-br ${MOOD_COLORS[i % MOOD_COLORS.length]} border border-white/10 p-6 transition-transform hover:scale-[1.02]`}
            >
              <span className="text-lg font-semibold text-white">{mood.title}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
