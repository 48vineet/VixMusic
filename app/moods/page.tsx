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

// Saturated, solid colors for a premium, non-dull look
const MOOD_COLORS = [
  "bg-[#E8115B]", // Pink/Red
  "bg-[#148A08]", // Green
  "bg-[#BC4639]", // Orange/Red
  "bg-[#8D67AB]", // Purple
  "bg-[#1E3264]", // Deep Blue
  "bg-[#777777]", // Gray
  "bg-[#AF2896]", // Bright Purple
  "bg-[#D84000]", // Bright Orange
  "bg-[#006450]", // Dark Teal
  "bg-[#8C1932]", // Maroon
  "bg-[#503750]", // Eggplant
  "bg-[#0D73EC]", // Blue
];

export default async function MoodsPage() {
  const data = await getMoodsPage();
  const moods: Playlist[] = data?.playlists ?? [];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-12 px-4 py-8">
      {/* Header — clean, minimal, typographic */}
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">Browse by vibe</p>
        <h1 className="text-5xl font-bold tracking-tight text-white">Moods & Genres</h1>
      </header>

      {moods.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-20 text-center">
          <p className="text-sm font-medium text-white/70">No categories found</p>
          <p className="text-sm text-white/40">
            Moods & Genres will appear here once the Innertube connection is active.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {moods.map((mood, i) => (
            <Link
              key={`${mood.title}-${i}`}
              href={`/explore?browseId=${encodeURIComponent(mood.id)}${mood.params ? `&params=${encodeURIComponent(mood.params)}` : ""}`}
              className={`relative h-28 overflow-hidden rounded-xl ${MOOD_COLORS[i % MOOD_COLORS.length]} p-5 shadow-md active:opacity-90`}
            >
              {/* The Title */}
              <span className="relative z-10 text-xl font-bold tracking-tight text-white">
                {mood.title}
              </span>

              {/* Downgrade gradient overlay: ensures vibrancy at top, depth at bottom */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-white/10" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
