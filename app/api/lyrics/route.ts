import { NextRequest, NextResponse } from "next/server";
import { KuGouLyricsProvider } from "@/lib/lyrics/kugou";
import { BetterLyricsProvider } from "@/lib/lyrics/betterlyrics";
import { LrcLibLyricsProvider } from "@/lib/lyrics/lrclib";

/**
 * Server-side lyrics route — runs ALL three providers in parallel.
 *
 * Pass 1: title + artist (all providers in parallel).
 * Pass 2: title-only, no artist — only when Pass 1 found nothing AND an artist was
 *         supplied. This catches Indian/Bollywood songs where the YouTube artist field
 *         holds a channel/label name (T-Series, Zee Music) that doesn't match any
 *         lyrics database entry.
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

  // ── Pass 1: title + artist ──────────────────────────────────────────────────
  const [better1, lrclib1, kugou1] = await Promise.allSettled([
    run("BetterLyrics", () => BetterLyricsProvider.getLyrics(title, artist, durationSec)),
    run("LrcLib",       () => LrcLibLyricsProvider.getLyrics(title, artist, durationSec)),
    run("KuGou",        () => KuGouLyricsProvider.getLyrics(title, artist, durationSec)),
  ]);

  const results: ProviderResult[] = [];
  for (const settled of [better1, lrclib1, kugou1]) {
    if (settled.status === "fulfilled" && settled.value) {
      results.push(settled.value);
    }
  }

  // ── Pass 2: title-only (no artist) ─────────────────────────────────────────
  // Only run when Pass 1 found nothing AND an artist was supplied. Skips providers
  // that already succeeded to avoid duplicate pills.
  if (results.length === 0 && artist) {
    console.log(
      `[Lyrics] Pass 1 empty — retrying title-only for videoId=${videoId}`,
    );

    const pass1Names = new Set(results.map((r) => r.provider));

    const [better2, lrclib2, kugou2] = await Promise.allSettled([
      pass1Names.has("BetterLyrics") ? Promise.resolve(null) :
        run("BetterLyrics", () => BetterLyricsProvider.getLyrics(title, "", durationSec)),
      pass1Names.has("LrcLib") ? Promise.resolve(null) :
        run("LrcLib",       () => LrcLibLyricsProvider.getLyrics(title, "", durationSec)),
      pass1Names.has("KuGou") ? Promise.resolve(null) :
        run("KuGou",        () => KuGouLyricsProvider.getLyrics(title, "", durationSec)),
    ]);

    for (const settled of [better2, lrclib2, kugou2]) {
      if (settled.status === "fulfilled" && settled.value) {
        results.push(settled.value);
      }
    }
  }

  console.log(
    `[Lyrics] Done for videoId=${videoId} — ${results.length} provider(s) found: ${results.map((r) => r.provider).join(", ") || "none"}`,
  );

  return NextResponse.json({ results });
}
