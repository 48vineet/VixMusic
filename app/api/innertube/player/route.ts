import { NextResponse } from "next/server";
import type { ParsedPlayerResponse } from "@/lib/innertube/types";
import { PoTokenMinter } from "@/lib/potoken";

/**
 * Player route: Resolves a playable audio stream URL for a given video ID.
 *
 * Strategy (based on ArchiveTune core module analysis):
 * 1. ANDROID_VR + visitorData (primary) — direct stream URLs, no signature decipher needed.
 *    Requires visitorData in both the request body context and X-Goog-Visitor-Id header.
 * 2. WEB_REMIX + poToken + signatureTimestamp (metadata fallback) — returns rich metadata
 *    (loudnessDb, correct YT Music titles) but streams are ciphered and need decipher.
 *    Currently used for metadata enrichment only since all JS decipher extractors are broken
 *    against YouTube's latest ES6 player.js obfuscation (July 2026).
 *
 * Key findings from ArchiveTune core (core/src/main/kotlin/.../YouTubeClient.kt):
 * - ANDROID_VR: clientVersion "1.37", clientId "28", no login/STS needed
 * - WEB_REMIX: clientVersion "1.20260213.01.00", clientId "67", uses STS + poToken
 * - visitorData MUST be provided for ANDROID_VR or it returns LOGIN_REQUIRED
 *
 * Every fallback is logged with reason for observability.
 */

// ── Client constants (from core/src/main/kotlin/.../YouTubeClient.kt) ────────

const ANDROID_VR_USER_AGENT =
  "com.google.android.apps.youtube.vr.oculus/1.37 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1; Cronet/107.0.5284.2)";

const WEB_REMIX_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";

// ── Fallback tracking (for /api/internal/potoken-status) ─────────────────────

let fallbackCount = 0;
let primarySuccessCount = 0;
export function getFallbackStats() {
  return { fallbackCount, primarySuccessCount };
}

// ── visitorData singleton ────────────────────────────────────────────────────

let cachedVisitorData: string | null = null;
let visitorDataExpiresAt = 0;
const VISITOR_DATA_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

async function getVisitorData(): Promise<string> {
  if (cachedVisitorData && Date.now() < visitorDataExpiresAt) {
    return cachedVisitorData;
  }

  // Try to get visitorData from the PoTokenMinter (it already creates one)
  const minter = PoTokenMinter.getInstance();
  const session = await minter.getSessionToken();
  if (session?.visitorData) {
    cachedVisitorData = session.visitorData;
    visitorDataExpiresAt = Date.now() + VISITOR_DATA_TTL_MS;
    return cachedVisitorData;
  }

  // Fallback: create visitorData via a simple browse request
  const response = await fetch(
    "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        context: {
          client: { clientName: "WEB_REMIX", clientVersion: "1.20260213.01.00", gl: "US", hl: "en" },
        },
        browseId: "FEmusic_home",
      }),
    },
  );
  const data = await response.json();
  const vd = data?.responseContext?.visitorData as string | undefined;
  if (vd) {
    cachedVisitorData = vd;
    visitorDataExpiresAt = Date.now() + VISITOR_DATA_TTL_MS;
    return vd;
  }

  throw new Error("Failed to obtain visitorData");
}

// ── ANDROID_VR + visitorData (Primary — direct URLs) ─────────────────────────

async function getStreamFromAndroidVR(videoId: string): Promise<ParsedPlayerResponse> {
  const visitorData = await getVisitorData();

  const body = JSON.stringify({
    context: {
      client: {
        clientName: "ANDROID_VR",
        clientVersion: "1.37",
        osName: "Android",
        osVersion: "12",
        deviceMake: "Oculus",
        deviceModel: "Quest 3",
        androidSdkVersion: "32",
        visitorData,
      },
    },
    videoId,
    contentCheckOk: true,
    racyCheckOk: true,
  });

  const response = await fetch(
    "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": ANDROID_VR_USER_AGENT,
        "X-YouTube-Client-Name": "28",
        "X-YouTube-Client-Version": "1.37",
        "X-Goog-Visitor-Id": visitorData,
      },
      body,
    },
  );

  if (!response.ok) {
    throw new Error(`ANDROID_VR API returned ${response.status}`);
  }

  const data = await response.json();
  return parsePlayerResponse(data, videoId, null, "ANDROID_VR");
}

// ── WEB_REMIX + poToken (Metadata source / future primary when decipher works) ──

async function getMetadataFromWebRemix(videoId: string): Promise<ParsedPlayerResponse> {
  const minter = PoTokenMinter.getInstance();
  const tokens = await minter.getTokensForPlayer(videoId);

  if (!tokens) {
    throw new Error("PoToken minter returned null — minting failed");
  }

  const { playerPoToken, streamPoToken, visitorData } = tokens;

  const body = JSON.stringify({
    context: {
      client: {
        clientName: "WEB_REMIX",
        clientVersion: "1.20260213.01.00",
        gl: "US",
        hl: "en",
        visitorData,
      },
      request: { internalExperimentFlags: [], useSsl: true },
      user: { lockedSafetyMode: false },
    },
    videoId,
    playlistId: null,
    playbackContext: {
      contentPlaybackContext: { signatureTimestamp: 20632 },
    },
    serviceIntegrityDimensions: {
      poToken: playerPoToken,
    },
  });

  const response = await fetch(
    "https://music.youtube.com/youtubei/v1/player?prettyPrint=false",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": WEB_REMIX_USER_AGENT,
        "X-Goog-Api-Format-Version": "1",
        "X-YouTube-Client-Name": "67",
        "X-YouTube-Client-Version": "1.20260213.01.00",
        "X-Origin": "https://music.youtube.com",
        "Referer": "https://music.youtube.com/",
        "X-Goog-Visitor-Id": visitorData,
      },
      body,
    },
  );

  if (!response.ok) {
    throw new Error(`WEB_REMIX API returned ${response.status}`);
  }

  const data = await response.json();
  return parsePlayerResponse(data, videoId, streamPoToken, "WEB_REMIX");
}

// ── Response Parser ──────────────────────────────────────────────────────────

function parsePlayerResponse(
  data: Record<string, unknown>,
  videoId: string,
  streamPoToken: string | null,
  clientName: string,
): ParsedPlayerResponse {
  const playabilityStatus = (data.playabilityStatus as Record<string, unknown>)?.status as string | undefined;
  const videoDetails = data.videoDetails as Record<string, unknown> | undefined;
  const streamingData = data.streamingData as Record<string, unknown> | undefined;

  const allFormats = [
    ...((streamingData?.adaptiveFormats as Array<Record<string, unknown>>) ?? []),
    ...((streamingData?.formats as Array<Record<string, unknown>>) ?? []),
  ];

  const audioFormats = allFormats
    .filter((f) => (f.mimeType as string)?.startsWith("audio/") && f.url)
    .sort((a, b) => ((b.bitrate as number) ?? 0) - ((a.bitrate as number) ?? 0));

  const bestFormat = audioFormats[0] as { url: string; mimeType: string; bitrate: number } | undefined;

  // For WEB_REMIX: append poToken to stream URL (when decipher is available)
  let streamUrl = bestFormat?.url ?? null;
  if (streamUrl && streamPoToken) {
    const sep = streamUrl.includes("?") ? "&" : "?";
    streamUrl = `${streamUrl}${sep}pot=${streamPoToken}`;
  }

  const thumbnail = videoDetails?.thumbnail as Record<string, unknown> | undefined;
  const thumbnails = thumbnail?.thumbnails as Array<Record<string, unknown>> | undefined;

  return {
    song: {
      id: videoId,
      videoId,
      title: (videoDetails?.title as string) ?? "Unknown track",
      artists: (videoDetails?.author as string)
        ? [{ id: (videoDetails?.channelId as string) ?? "", name: videoDetails?.author as string }]
        : [],
      duration: (videoDetails?.lengthSeconds as string) ?? "0",
      thumbnailUrl: thumbnails?.slice(-1)[0]?.url as string | undefined,
      explicit: false,
      isMusicVideo: false,
    },
    stream: streamUrl
      ? {
          url: streamUrl,
          mimeType: bestFormat!.mimeType,
          bitrate: bestFormat!.bitrate,
          clientName,
        }
      : null,
    expiresInSeconds: streamingData?.expiresInSeconds as number | undefined,
    playabilityStatus,
  };
}

// ── Route Handler ────────────────────────────────────────────────────────────

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const videoId = searchParams.get("videoId");

  if (!videoId) {
    return NextResponse.json({ error: "videoId is required" }, { status: 400 });
  }

  try {
    // Strategy 1: ANDROID_VR + visitorData (primary — direct stream URLs)
    try {
      const result = await getStreamFromAndroidVR(videoId);
      if (result.stream && result.playabilityStatus === "OK") {
        primarySuccessCount++;
        console.log(`[Player] ${videoId}: ANDROID_VR OK — "${result.song.title}" (${result.stream.bitrate}bps)`);
        return NextResponse.json(result);
      }
      console.warn(`[Player] ${videoId}: ANDROID_VR status=${result.playabilityStatus}, trying WEB_REMIX metadata`);
    } catch (err) {
      console.warn(`[Player] ${videoId}: ANDROID_VR failed: ${err instanceof Error ? err.message : err}`);
    }

    // Strategy 2: WEB_REMIX + poToken (metadata — streams are ciphered, not directly usable yet)
    fallbackCount++;
    try {
      const result = await getMetadataFromWebRemix(videoId);
      if (result.stream && result.playabilityStatus === "OK") {
        // WEB_REMIX returned a direct URL (happens when decipher is working)
        console.log(`[Player] ${videoId}: WEB_REMIX+poToken OK — "${result.song.title}"`);
        return NextResponse.json(result);
      }
      // WEB_REMIX returns OK but with ciphered URLs — return metadata without stream
      if (result.playabilityStatus === "OK") {
        console.log(`[Player] ${videoId}: WEB_REMIX metadata OK (ciphered streams) — "${result.song.title}"`);
        return NextResponse.json(result);
      }
      console.warn(`[Player] ${videoId}: WEB_REMIX status=${result.playabilityStatus}`);
    } catch (err) {
      console.warn(`[Player] ${videoId}: WEB_REMIX failed: ${err instanceof Error ? err.message : err}`);
    }

    // All strategies exhausted
    return NextResponse.json({
      song: { id: videoId, videoId, title: "Unavailable", artists: [], duration: "0" },
      stream: null,
      playabilityStatus: "ERROR",
      error: "All player strategies failed",
    });
  } catch (error) {
    console.error(`[Player] All strategies failed for ${videoId}:`, error);
    return NextResponse.json({
      song: { id: videoId, videoId, title: "Error", artists: [], duration: "0" },
      stream: null,
      playabilityStatus: "ERROR",
      error: error instanceof Error ? error.message : "Failed to resolve stream",
    });
  }
}
