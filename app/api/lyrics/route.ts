import { NextRequest, NextResponse } from "next/server";
import { KuGouLyricsProvider } from "@/lib/lyrics";

/**
 * Server-side lyrics route — runs KuGou only.
 *
 * BetterLyrics and LrcLib are called directly from the browser (client-side)
 * in lib/player/audio.ts because:
 *   - LrcLib returns 403 from server/datacenter IPs (Cloudflare block)
 *   - BetterLyrics requires an API key for uncached songs when called server-side
 *   Both work fine from browser/residential IPs.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const title = searchParams.get("title");
  const artist = searchParams.get("artist");
  const duration = searchParams.get("duration");
  const videoId = searchParams.get("videoId");

  if (!title || !artist) {
    return NextResponse.json(
      { error: "Missing required params: title, artist" },
      { status: 400 },
    );
  }

  const durationSec = duration ? parseInt(duration, 10) : 0;

  console.log(`[Lyrics/KuGou] title="${title}" artist="${artist}" duration=${durationSec} videoId=${videoId ?? "-"}`);

  try {
    const lyrics = await KuGouLyricsProvider.getLyrics(title, artist, durationSec, undefined, videoId ?? undefined);
    console.log(`[Lyrics/KuGou] ${lyrics ? `OK (${lyrics.length} chars)` : "null"}`);
    return NextResponse.json({ lyrics: lyrics ?? null, provider: lyrics ? "KuGou" : null });
  } catch (err) {
    console.error("[Lyrics/KuGou] threw:", err);
    return NextResponse.json({ lyrics: null, provider: null });
  }
}
