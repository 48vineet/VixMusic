import { NextResponse } from "next/server";

/**
 * Finds Apple's public 30-second sample of a song, which `lib/player/beat.ts` measures for the waves.
 * Response: { preview: string | null }
 */

interface Track {
  trackName?: string;
  artistName?: string;
  trackTimeMillis?: number;
  previewUrl?: string;
}

const DAY = 60 * 60 * 24;
/** Versions that sound different, so they must be in both titles or in neither. */
const VERSIONS = ["remix", "mix", "live", "slowed", "sped", "lofi", "acoustic", "instrumental", "karaoke", "cover", "reprise", "unplugged"];

const wordsOf = (text: string): string[] =>
  text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]+/gu) ?? [];
const plain = (title: string) => wordsOf(title.replace(/[([].*?[)\]]/g, " ").replace(/\s[-–]\s.*$/, "")).join("");

function pickTrack(tracks: Track[], title: string, artist: string, seconds: number) {
  const wanted = plain(title) || wordsOf(title).join("");
  const words = wordsOf(title);
  const artists = artist.split(/,|&/).map((name) => wordsOf(name).join("")).filter(Boolean);

  return tracks
    .map((track) => {
      const name = track.trackName ?? "";
      const nameWords = wordsOf(name);
      const singers = wordsOf(track.artistName ?? "").join("");
      const off = seconds && track.trackTimeMillis ? Math.abs(track.trackTimeMillis / 1000 - seconds) : 60;
      const sameTitle = (plain(name) || nameWords.join("")) === wanted;
      const sameVersion = VERSIONS.every((word) => words.includes(word) === nameWords.includes(word));
      const sameArtist = artists.some((one) => singers.includes(one));
      // The artist's own remix mostly keeps the beat, so it will do when the song itself is missing
      const remix = nameWords.includes("remix") && sameArtist;
      const fits = Boolean(track.previewUrl) && sameTitle && (sameVersion ? sameArtist || off <= 3 : remix);
      return { track, off: sameVersion ? off : off + 1000, fits };
    })
    .filter(({ fits }) => fits)
    .sort((a, b) => a.off - b.off)[0]?.track;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = searchParams.get("title")?.slice(0, 200);
  const artist = searchParams.get("artist")?.slice(0, 200) ?? "";
  const seconds = Number(searchParams.get("duration")) || 0;
  if (!title) return NextResponse.json({ error: "title is required" }, { status: 400 });

  let failed = false;
  // YouTube's first artist is sometimes one the store doesn't list, so the title alone is tried too
  const searches = [
    { term: `${title} ${artist.split(",")[0]}`.trim(), country: "IN" },
    { term: title, country: "IN" },
    { term: `${title} ${artist.split(",")[0]}`.trim(), country: "US" },
  ];
  for (const search of searches) {
    try {
      const query = new URLSearchParams({ ...search, entity: "song", limit: "25" });
      const response = await fetch(`https://itunes.apple.com/search?${query}`, {
        next: { revalidate: DAY },
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) throw new Error(`Song search failed: ${response.status}`);
      const { results = [] } = (await response.json()) as { results?: Track[] };
      const track = pickTrack(results, title, artist, seconds);
      if (track) {
        return NextResponse.json({ preview: track.previewUrl }, { headers: { "Cache-Control": `public, max-age=${DAY}` } });
      }
    } catch {
      failed = true;
    }
  }
  return NextResponse.json({ preview: null }, { status: failed ? 502 : 200 });
}
