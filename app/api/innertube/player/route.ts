import { NextResponse } from "next/server";
import type { ParsedPlayerResponse } from "@/lib/innertube/types";
import { incrementFallback, incrementPrimarySuccess } from "@/lib/player/fallback-stats";
import { getAccessToken } from "@/lib/auth/session";

/**
 * Player route: Resolves a playable audio stream URL for a given video ID.
 *
 * OAuth token compatibility matrix:
 *   The app uses the YouTube TV OAuth client (861556708454-...).
 *   Tokens from this client are accepted by YouTube InnerTube ONLY when paired
 *   with WEB-family client contexts. Sending them with ANDROID/IOS contexts
 *   returns HTTP 400 Bad Request.
 *
 * Strategy when OAuth token is available (logged-in user or server token):
 *   1. WEB_REMIX  — YouTube Music web client, works perfectly with TV OAuth token.
 *   2. TVHTML5_SIMPLY_EMBEDDED — TV embed, also web-family, no poToken needed.
 *
 * Strategy without OAuth token (unauthenticated, no env token):
 *   1. TVHTML5_SIMPLY_EMBEDDED — embed client, works from many datacenter IPs.
 *   2. ANDROID  — direct stream URLs, no token needed.
 *   3. ANDROID_VR + visitorData
 *   4. ANDROID_MUSIC
 *   5. IOS (HLS)
 */

// ── Per-client config ─────────────────────────────────────────────────────────

const CLIENTS = {
  WEB_REMIX: {
    context: {
      clientName: "WEB_REMIX",
      clientVersion: "1.20260213.01.00",
      hl: "en",
      gl: "US",
    },
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "X-YouTube-Client-Name": "67",
      "X-YouTube-Client-Version": "1.20260213.01.00",
      "Origin": "https://music.youtube.com",
      "Referer": "https://music.youtube.com/",
    },
    endpoint: "https://music.youtube.com/youtubei/v1/player?prettyPrint=false",
    extra: {},
    /** Requires OAuth token — returns 403 without one on datacenter IPs */
    requiresAuth: true,
  },

  TVHTML5_SIMPLY_EMBEDDED: {
    context: {
      clientName: "TVHTML5_SIMPLY_EMBEDDED_PLAYER",
      clientVersion: "2.0",
    },
    headers: {
      "User-Agent": "Mozilla/5.0 (CrKey armv7l 1.5.44178) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "X-YouTube-Client-Name": "85",
      "X-YouTube-Client-Version": "2.0",
    },
    endpoint: "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
    extra: {
      /** thirdParty.embedUrl tells YT this is a legitimate embed request */
      thirdParty: { embedUrl: "https://www.youtube.com/embed/" },
    },
    requiresAuth: false,
  },

  ANDROID: {
    context: {
      clientName: "ANDROID",
      clientVersion: "20.49.37",
      osName: "Android",
      osVersion: "14",
      androidSdkVersion: "34",
      deviceMake: "Google",
      deviceModel: "Pixel 8 Pro",
    },
    headers: {
      "User-Agent": "com.google.android.youtube/20.49.37 (Linux; U; Android 14; en_US; Pixel 8 Pro)",
      "X-YouTube-Client-Name": "3",
      "X-YouTube-Client-Version": "20.49.37",
    },
    endpoint: "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
    extra: {},
    requiresAuth: false,
  },

  ANDROID_VR: {
    context: {
      clientName: "ANDROID_VR",
      clientVersion: "1.60.19",
      osName: "Android",
      osVersion: "12",
      deviceMake: "Oculus",
      deviceModel: "Quest 3",
      androidSdkVersion: "32",
    },
    headers: {
      "User-Agent": "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1; Cronet/112.0.5615.101)",
      "X-YouTube-Client-Name": "28",
      "X-YouTube-Client-Version": "1.60.19",
    },
    endpoint: "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
    extra: {},
    needsVisitorData: true,
    requiresAuth: false,
  },

  ANDROID_MUSIC: {
    context: {
      clientName: "ANDROID_MUSIC",
      clientVersion: "7.27.52",
      androidSdkVersion: "34",
      osName: "Android",
      osVersion: "14",
      deviceMake: "Google",
      deviceModel: "Pixel 8 Pro",
    },
    headers: {
      "User-Agent": "com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 14; Pixel 8 Pro)",
      "X-YouTube-Client-Name": "21",
      "X-YouTube-Client-Version": "7.27.52",
    },
    endpoint: "https://music.youtube.com/youtubei/v1/player?prettyPrint=false",
    extra: {},
    requiresAuth: false,
  },

  IOS: {
    context: {
      clientName: "IOS",
      clientVersion: "20.49.4",
      deviceModel: "iPhone16,2",
      osName: "iOS",
      osVersion: "18.2.1",
    },
    headers: {
      "User-Agent": "com.google.ios.youtube/20.49.4 (iPhone16,2; U; CPU iOS 18_2_1 like Mac OS X;)",
      "X-YouTube-Client-Name": "5",
      "X-YouTube-Client-Version": "20.49.4",
    },
    endpoint: "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
    extra: {},
    requiresAuth: false,
  },
} as const;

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

  return "";
}

// ── Server-side OAuth token (for unauthenticated visitors on datacenter IPs) ──
//
// Set YOUTUBE_SERVER_TOKEN=<refresh_token> in your Vercel environment variables.
// This token will be used when no user is logged in.

let _serverAccessToken: string | null = null;
let _serverTokenExpiresAt = 0;

async function getServerToken(): Promise<string | null> {
  const refreshToken = process.env.YOUTUBE_SERVER_TOKEN;
  if (!refreshToken) return null;

  if (_serverAccessToken && Date.now() < _serverTokenExpiresAt - 60_000) {
    return _serverAccessToken;
  }

  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.YOUTUBE_CLIENT_ID ?? "861556708454-d6dlm3lh05idd8npek18k6be8ba3oc68.apps.googleusercontent.com",
        client_secret: process.env.YOUTUBE_CLIENT_SECRET ?? "SboVhoG9s0rNafixCSGGKXAT",
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
      signal: AbortSignal.timeout(8_000),
    });

    if (!res.ok) {
      console.error(`[Player] Server token refresh failed: ${res.status}`);
      return null;
    }

    const data = await res.json() as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;

    _serverAccessToken = data.access_token;
    _serverTokenExpiresAt = Date.now() + (data.expires_in ?? 3600) * 1000;
    console.log("[Player] Server OAuth token refreshed");
    return _serverAccessToken;
  } catch (err) {
    console.error("[Player] Server token refresh threw:", err);
    return null;
  }
}

// ── Response Parser ───────────────────────────────────────────────────────────

function parsePlayerResponse(
  data: Record<string, unknown>,
  videoId: string,
  clientName: string,
): ParsedPlayerResponse {
  const ps = data.playabilityStatus as Record<string, unknown> | undefined;
  const playabilityStatus = ps?.status as string | undefined;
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

// ── Generic player fetcher ────────────────────────────────────────────────────

type ClientKey = keyof typeof CLIENTS;

async function fetchPlayer(
  videoId: string,
  clientKey: ClientKey,
  options: { visitorData?: string; accessToken?: string } = {},
): Promise<ParsedPlayerResponse> {
  const cfg = CLIENTS[clientKey];
  const { visitorData, accessToken } = options;

  const clientCtx: Record<string, unknown> = { ...cfg.context };
  if (visitorData) clientCtx.visitorData = visitorData;

  const bodyObj: Record<string, unknown> = {
    context: { client: clientCtx },
    videoId,
    contentCheckOk: true,
    racyCheckOk: true,
    ...("extra" in cfg ? cfg.extra : {}),
  };

  const reqHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...cfg.headers,
  };

  if (visitorData) reqHeaders["X-Goog-Visitor-Id"] = visitorData;

  // Only attach the OAuth token to WEB-family clients.
  // The TV OAuth client token (861556708454-...) is ONLY compatible with
  // WEB-family InnerTube contexts. Sending it with ANDROID/IOS contexts
  // returns HTTP 400.
  const isWebFamily = cfg.requiresAuth || clientKey === "TVHTML5_SIMPLY_EMBEDDED";
  if (accessToken && isWebFamily) {
    reqHeaders["Authorization"] = `Bearer ${accessToken}`;
    reqHeaders["X-Goog-AuthUser"] = "0";
  }

  const response = await fetch(cfg.endpoint, {
    method: "POST",
    headers: reqHeaders,
    body: JSON.stringify(bodyObj),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) throw new Error(`${clientKey} API returned ${response.status}`);
  const data = await response.json();
  return parsePlayerResponse(data, videoId, clientKey);
}

// ── Route Handler ─────────────────────────────────────────────────────────────

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const videoId = searchParams.get("videoId");

  if (!videoId) {
    return NextResponse.json({ error: "videoId is required" }, { status: 400 });
  }

  try {
    const userToken = await getAccessToken().catch(() => null);
    const accessToken = userToken ?? await getServerToken();

    if (accessToken) {
      console.log(`[Player] ${videoId}: using ${userToken ? "user" : "server"} OAuth token`);
    } else {
      console.warn(`[Player] ${videoId}: no OAuth token — unauthenticated path`);
    }

    // ── With OAuth token: WEB_REMIX first (TV OAuth token is WEB-compatible) ──
    if (accessToken) {
      try {
        const result = await fetchPlayer(videoId, "WEB_REMIX", { accessToken });
        if (result.stream && result.playabilityStatus === "OK") {
          incrementPrimarySuccess();
          console.log(`[Player] ${videoId}: WEB_REMIX OK — "${result.song.title}" (${result.stream.bitrate ?? "HLS"}bps)`);
          return NextResponse.json(result);
        }
        console.warn(`[Player] ${videoId}: WEB_REMIX status=${result.playabilityStatus}, trying TVHTML5_SIMPLY_EMBEDDED`);
      } catch (err) {
        console.warn(`[Player] ${videoId}: WEB_REMIX failed: ${err instanceof Error ? err.message : err}`);
      }

      // TVHTML5_SIMPLY_EMBEDDED also accepts web-family tokens
      try {
        const result = await fetchPlayer(videoId, "TVHTML5_SIMPLY_EMBEDDED", { accessToken });
        if (result.stream && result.playabilityStatus === "OK") {
          console.log(`[Player] ${videoId}: TVHTML5_SIMPLY_EMBEDDED OK — "${result.song.title}" (${result.stream.bitrate ?? "HLS"}bps)`);
          return NextResponse.json(result);
        }
        console.warn(`[Player] ${videoId}: TVHTML5_SIMPLY_EMBEDDED status=${result.playabilityStatus}`);
      } catch (err) {
        console.warn(`[Player] ${videoId}: TVHTML5_SIMPLY_EMBEDDED failed: ${err instanceof Error ? err.message : err}`);
      }
    }

    // ── Without OAuth token (or as final fallback): unauthenticated clients ───
    incrementFallback();

    // Strategy: TVHTML5_SIMPLY_EMBEDDED (no token)
    try {
      const result = await fetchPlayer(videoId, "TVHTML5_SIMPLY_EMBEDDED");
      if (result.stream && result.playabilityStatus === "OK") {
        console.log(`[Player] ${videoId}: TVHTML5_SIMPLY_EMBEDDED (unauth) OK — "${result.song.title}"`);
        return NextResponse.json(result);
      }
      console.warn(`[Player] ${videoId}: TVHTML5_SIMPLY_EMBEDDED (unauth) status=${result.playabilityStatus}, trying ANDROID`);
    } catch (err) {
      console.warn(`[Player] ${videoId}: TVHTML5_SIMPLY_EMBEDDED (unauth) failed: ${err instanceof Error ? err.message : err}`);
    }

    // Strategy: ANDROID (no token)
    try {
      const result = await fetchPlayer(videoId, "ANDROID");
      if (result.stream && result.playabilityStatus === "OK") {
        console.log(`[Player] ${videoId}: ANDROID OK — "${result.song.title}" (${result.stream.bitrate}bps)`);
        return NextResponse.json(result);
      }
      console.warn(`[Player] ${videoId}: ANDROID status=${result.playabilityStatus}, trying ANDROID_VR`);
    } catch (err) {
      console.warn(`[Player] ${videoId}: ANDROID failed: ${err instanceof Error ? err.message : err}`);
    }

    // Strategy: ANDROID_VR + visitorData (no token)
    try {
      const visitorData = await getVisitorData().catch(() => "");
      const result = await fetchPlayer(videoId, "ANDROID_VR", { visitorData: visitorData || undefined });
      if (result.stream && result.playabilityStatus === "OK") {
        console.log(`[Player] ${videoId}: ANDROID_VR OK — "${result.song.title}" (${result.stream.bitrate}bps)`);
        return NextResponse.json(result);
      }
      console.warn(`[Player] ${videoId}: ANDROID_VR status=${result.playabilityStatus}, trying ANDROID_MUSIC`);
    } catch (err) {
      console.warn(`[Player] ${videoId}: ANDROID_VR failed: ${err instanceof Error ? err.message : err}`);
    }

    // Strategy: ANDROID_MUSIC (no token)
    try {
      const result = await fetchPlayer(videoId, "ANDROID_MUSIC");
      if (result.stream && result.playabilityStatus === "OK") {
        console.log(`[Player] ${videoId}: ANDROID_MUSIC OK — "${result.song.title}" (${result.stream.bitrate}bps)`);
        return NextResponse.json(result);
      }
      console.warn(`[Player] ${videoId}: ANDROID_MUSIC status=${result.playabilityStatus}, trying IOS`);
    } catch (err) {
      console.warn(`[Player] ${videoId}: ANDROID_MUSIC failed: ${err instanceof Error ? err.message : err}`);
    }

    // Strategy: IOS HLS (no token, last resort)
    try {
      const result = await fetchPlayer(videoId, "IOS");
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
