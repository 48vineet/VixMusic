import Link from "next/link";
import type { Playlist } from "@/lib/models/types";
import { createInnerTube, parseBrowseResponse } from "@/lib/innertube";

async function getMoodsPage() {
  try {
    const innertube = await createInnerTube();
    const response = await innertube.browse("FEmusic_moods_and_genres");
    return parseBrowseResponse(response);
  } catch {
    return null;
  }
}

const MOOD_COLORS = [
  "bg-[#E8115B]",
  "bg-[#148A08]",
  "bg-[#BC4639]",
  "bg-[#8D67AB]",
  "bg-[#1E3264]",
  "bg-[#777777]",
  "bg-[#AF2896]",
  "bg-[#D84000]",
  "bg-[#006450]",
  "bg-[#8C1932]",
  "bg-[#503750]",
  "bg-[#0D73EC]",
];

export default async function MoodsPage() {
  const data = await getMoodsPage();
  const moods: Playlist[] = data?.playlists ?? [];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-12 px-4 py-8">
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
              <span className="relative z-10 text-xl font-bold tracking-tight text-white">
                {mood.title}
              </span>
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-white/10" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
