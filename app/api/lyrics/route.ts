import { NextRequest, NextResponse } from "next/server";
import { KuGouLyricsProvider } from "@/lib/lyrics/kugou";
import { BetterLyricsProvider } from "@/lib/lyrics/betterlyrics";
import { LrcLibLyricsProvider } from "@/lib/lyrics/lrclib";

/**
 * Server-side lyrics route — runs ALL three providers in parallel.
 *
 * All providers are called server-side to avoid:
 *   - CORS blocks on browser fetch to external APIs
 *   - Forbidden `User-Agent` header being stripped by the browser
 *   - Cloudflare 403s from datacenter IPs (Next.js server has a residential-like
 *     outbound IP on most hosts; worst case use the proxy fallback below)
 *
 * Returns the first result that arrives for each provider independently as
 * a JSON array so the client can add each pill as it arrives — but since this
 * is a single HTTP response we wait for all three to settle and return all.
 *
 * Response: { results: Array<{ provider: string; lyrics: string }> }
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const title = searchParams.get("title");
  const artist = searchParams.get("artist") ?? "";
  const duration = searchParams.get("duration");
  const videoId = searchParams.get("videoId") ?? "-";

  if (!title) {
    return NextResponse.json({ error: "Missing required param: title" }, { status: 400 });
  }

  const durationSec = duration ? parseInt(duration, 10) : 0;

  console.log(
    `[Lyrics] Searching — title="${title}" artist="${artist}" duration=${durationSec}s videoId=${videoId}`,
  );

  type ProviderResult = { provider: string; lyrics: string };

  const run = async (
    name: string,
    fn: () => Promise<string | null>,
  ): Promise<ProviderResult | null> => {
    try {
      const lyrics = await fn();
      if (lyrics) {
        console.log(`[Lyrics] ${name} → FOUND (${lyrics.length} chars) for videoId=${videoId}`);
        return { provider: name, lyrics };
      }
      console.log(`[Lyrics] ${name} → null for videoId=${videoId}`);
      return null;
    } catch (err) {
      console.error(`[Lyrics] ${name} → threw:`, err);
      return null;
    }
  };

  const [better, lrclib, kugou] = await Promise.allSettled([
    run("BetterLyrics", () =>
      BetterLyricsProvider.getLyrics(title, artist, durationSec),
    ),
    run("LrcLib", () =>
      LrcLibLyricsProvider.getLyrics(title, artist, durationSec),
    ),
    run("KuGou", () =>
      KuGouLyricsProvider.getLyrics(title, artist, durationSec),
    ),
  ]);

  const results: ProviderResult[] = [];
  for (const settled of [better, lrclib, kugou]) {
    if (settled.status === "fulfilled" && settled.value) {
      results.push(settled.value);
    }
  }

  console.log(
    `[Lyrics] Done for videoId=${videoId} — ${results.length} provider(s) found: ${results.map((r) => r.provider).join(", ") || "none"}`,
  );

  return NextResponse.json({ results });
}
