import { NextResponse } from "next/server";
import { PoTokenMinter } from "@/lib/potoken";
import { getFallbackStats } from "@/app/api/innertube/player/route";

/**
 * Health & observability endpoint for the poToken system.
 * Reports: minter status, cache stats, fallback frequency.
 */
export async function GET() {
  const minter = PoTokenMinter.getInstance();
  const { fallbackCount, primarySuccessCount } = getFallbackStats();

  return NextResponse.json({
    minter: {
      ready: minter.isReady,
      stats: minter.stats,
    },
    playback: {
      primarySuccessCount,
      fallbackCount,
      successRate: primarySuccessCount + fallbackCount > 0
        ? Math.round((primarySuccessCount / (primarySuccessCount + fallbackCount)) * 100)
        : null,
    },
    timestamp: new Date().toISOString(),
  });
}
