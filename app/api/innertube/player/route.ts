import { NextResponse } from "next/server";
import type { ParsedPlayerResponse } from "@/lib/innertube/types";
import { incrementFallback, incrementPrimarySuccess } from "@/lib/player/fallback-stats";

/**
 * Player route: Resolves a playable audio stream URL for a given video ID.
 *
 * Strategy:
 * 1. ANDROID_VR + visitorData (primary) — direct stream URLs, no signature decipher needed.
 *    Requires visitorData in both the request body context and X-Goog-Visitor-Id header.
 * 2. IOS client (fallback) — returns HLS manifest, works without poToken.
 *
 * WEB_REMIX has been removed — it requires a working PoToken/BotGuard setup which
 * cannot run server-side (BotGuard VM requires real browser signal collection).
 */

// ── Client constants ──────────────────────────────────────────────────────────

const ANDROID_VR_USER_AGENT =
  "com.google.android.apps.youtube.vr.oculus/1.37 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1; Cronet/107.0.5284.2)";

const IOS_USER_AGENT =
  "com.google.ios.youtube/20.49.4 (iPhone16,2; U; CPU iOS 18_2_1 like Mac OS X;)";

// ── visitorData cache ─────────────────────────────────────────────────────────

let _cachedVisitorData: string | null = null;
let _visitorDataExpiresAt = 0;
const VISITOR_DATA_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

async function getVisitorData(): Promise<string> {
  if (_cachedVisitorData && Date.now() < _visitorDataExpiresAt) {
    return _cachedVisitorData;
  }

  try {
    const res = await fetch(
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
        signal: AbortSignal.timeout(8_000),
      },
    );
    const data = await res.json();
    const vd = data?.responseContext?.visitorData as string | undefined;
    if (vd) {
      _cachedVisitorData = vd;
      _visitorDataExpiresAt = Date.now() + VISITOR_DATA_TTL_MS;
      return vd;
    }
  } catch {
    // fall through
  }

  throw new Error("Failed to obtain visitorData");
}

// ── Response Parser ───────────────────────────────────────────────────────────

function parsePlayerResponse(
  data: Record<string, unknown>,
  videoId: string,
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
  const hlsUrl = streamingData?.hlsManifestUrl as string | undefined;
  const streamUrl = bestFormat?.url ?? hlsUrl ?? null;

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
          mimeType: bestFormat?.mimeType ?? (hlsUrl ? "application/x-mpegURL" : undefined),
          bitrate: bestFormat?.bitrate,
          clientName,
        }
      : null,
    expiresInSeconds: streamingData?.expiresInSeconds as number | undefined,
    playabilityStatus,
  };
}

// ── Strategy 1: ANDROID_VR (primary) ─────────────────────────────────────────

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
      signal: AbortSignal.timeout(15_000),
    },
  );

  if (!response.ok) throw new Error(`ANDROID_VR API returned ${response.status}`);
  const data = await response.json();
  return parsePlayerResponse(data, videoId, "ANDROID_VR");
}

// ── Strategy 2: IOS (fallback — HLS, no poToken needed) ──────────────────────

async function getStreamFromIOS(videoId: string): Promise<ParsedPlayerResponse> {
  const body = JSON.stringify({
    context: {
      client: {
        clientName: "IOS",
        clientVersion: "20.49.4",
        deviceModel: "iPhone16,2",
        osName: "iOS",
        osVersion: "18.2.1",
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
        "User-Agent": IOS_USER_AGENT,
        "X-YouTube-Client-Name": "5",
        "X-YouTube-Client-Version": "20.49.4",
      },
      body,
      signal: AbortSignal.timeout(15_000),
    },
  );

  if (!response.ok) throw new Error(`IOS API returned ${response.status}`);
  const data = await response.json();
  return parsePlayerResponse(data, videoId, "IOS");
}

// ── Route Handler ─────────────────────────────────────────────────────────────

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const videoId = searchParams.get("videoId");

  if (!videoId) {
    return NextResponse.json({ error: "videoId is required" }, { status: 400 });
  }

  try {
    // Strategy 1: ANDROID_VR + visitorData (primary — direct opus/webm URLs)
    try {
      const result = await getStreamFromAndroidVR(videoId);
      if (result.stream && result.playabilityStatus === "OK") {
        incrementPrimarySuccess();
        console.log(`[Player] ${videoId}: ANDROID_VR OK — "${result.song.title}" (${result.stream.bitrate}bps)`);
        return NextResponse.json(result);
      }
      console.warn(`[Player] ${videoId}: ANDROID_VR status=${result.playabilityStatus}, trying IOS`);
    } catch (err) {
      console.warn(`[Player] ${videoId}: ANDROID_VR failed: ${err instanceof Error ? err.message : err}`);
    }

    // Strategy 2: IOS (fallback — returns HLS, no visitorData or poToken needed)
    incrementFallback();
    try {
      const result = await getStreamFromIOS(videoId);
      if (result.stream && result.playabilityStatus === "OK") {
        console.log(`[Player] ${videoId}: IOS OK — "${result.song.title}" (HLS)`);
        return NextResponse.json(result);
      }
      console.warn(`[Player] ${videoId}: IOS status=${result.playabilityStatus}`);
    } catch (err) {
      console.warn(`[Player] ${videoId}: IOS failed: ${err instanceof Error ? err.message : err}`);
    }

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
