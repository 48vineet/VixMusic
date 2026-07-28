import { NextResponse } from "next/server";
import type { ParsedPlayerResponse } from "@/lib/innertube/types";
import { incrementFallback, incrementPrimarySuccess } from "@/lib/player/fallback-stats";
import { getAccessToken } from "@/lib/auth/session";

/**
 * Player route — stream URL resolution.
 *
 * The app uses YouTube's TV device-code OAuth client (861556708454-...).
 * Tokens from this client work ONLY with TVHTML5-family InnerTube contexts.
 * WEB_REMIX returns 400. ANDROID/IOS return 400 or LOGIN_REQUIRED.
 *
 * Strategy with OAuth token (logged-in user or YOUTUBE_SERVER_TOKEN env var):
 *   1. TVHTML5  — the correct client for TV OAuth tokens. Returns direct streams.
 *   2. TVHTML5_SIMPLY_EMBEDDED — embed variant, also accepts the TV token.
 *
 * Strategy without OAuth token (unauthenticated, no server token configured):
 *   3. TVHTML5_SIMPLY_EMBEDDED — works from some datacenter IPs unauthenticated.
 *   4. ANDROID  — direct stream URLs without token on non-blocked IPs.
 *   5. ANDROID_VR + visitorData
 *   6. ANDROID_MUSIC
 *   7. IOS (HLS last resort)
 */

// ── Per-client config ─────────────────────────────────────────────────────────

const CLIENTS = {
  TVHTML5: {
    context: {
      clientName: "TVHTML5",
      clientVersion: "7.20250115.10.00",
    },
    headers: {
      "User-Agent": "Mozilla/5.0 (SMART-TV; Linux; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "X-YouTube-Client-Name": "7",
      "X-YouTube-Client-Version": "7.20250115.10.00",
      "Origin": "https://www.youtube.com",
      "Referer": "https://www.youtube.com/",
    },
    endpoint: "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
    extra: {},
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
      "Origin": "https://www.youtube.com",
      "Referer": "https://www.youtube.com/",
    },
    endpoint: "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
    extra: {
      thirdParty: { embedUrl: "https://www.youtube.com/embed/" },
    },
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
  },
} as const;

// ── TV-family clients that accept the TV OAuth token ─────────────────────────
// clientId 7 (TVHTML5) and clientId 85 (TVHTML5_SIMPLY_EMBEDDED) are issued
// under the same TV OAuth client and accept Bearer tokens from it.
const TV_OAUTH_CLIENTS = new Set<keyof typeof CLIENTS>(["TVHTML5", "TVHTML5_SIMPLY_EMBEDDED"]);

// ── Public mirror fallbacks (Piped / Invidious) when datacenter IPs are blocked ────────
const MIRROR_ENDPOINTS = [
  "https://pipedapi.kavin.rocks/streams/",
  "https://api.piped.video/streams/",
  "https://pipedapi.drgns.space/streams/",
  "https://inv.tux.pizza/api/v1/videos/",
  "https://invidious.nerdvpn.de/api/v1/videos/",
];

async function fetchPublicMirrorStream(videoId: string): Promise<ParsedPlayerResponse | null> {
  for (const endpoint of MIRROR_ENDPOINTS) {
    try {
      const res = await fetch(`${endpoint}${videoId}`, {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as Record<string, unknown>;

      if (Array.isArray(data.audioStreams) && data.audioStreams.length > 0) {
        const audioStreams = (
          data.audioStreams as Array<{ url?: string; mimeType?: string; bitrate?: number }>
        )
          .filter((s) => s.url)
          .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
        const best = audioStreams[0];
        if (best?.url) {
          console.log(`[Player] ${videoId}: Public Piped mirror OK (${endpoint})`);
          return {
            song: {
              id: videoId,
              videoId,
              title: (data.title as string) ?? "Track",
              artists: data.uploader ? [{ id: "", name: data.uploader as string }] : [],
              duration: String(data.duration ?? 0),
              explicit: false,
              isMusicVideo: false,
            },
            stream: {
              url: best.url,
              mimeType: best.mimeType ?? "audio/webm",
              bitrate: best.bitrate,
              clientName: "PIPED_MIRROR",
            },
            playabilityStatus: "OK",
          };
        }
      }

      if (Array.isArray(data.adaptiveFormats) && data.adaptiveFormats.length > 0) {
        const audioFormats = (
          data.adaptiveFormats as Array<{ url?: string; type?: string; bitrate?: string | number }>
        )
          .filter(
            (s) =>
              s.url &&
              (s.type?.startsWith("audio/") || s.type?.includes("opus") || s.type?.includes("m4a")),
          )
          .sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
        const best = audioFormats[0];
        if (best?.url) {
          console.log(`[Player] ${videoId}: Public Invidious mirror OK (${endpoint})`);
          return {
            song: {
              id: videoId,
              videoId,
              title: (data.title as string) ?? "Track",
              artists: data.author ? [{ id: "", name: data.author as string }] : [],
              duration: String(data.lengthSeconds ?? 0),
              explicit: false,
              isMusicVideo: false,
            },
            stream: {
              url: best.url,
              mimeType: best.type ?? "audio/webm",
              bitrate: Number(best.bitrate) || undefined,
              clientName: "INVIDIOUS_MIRROR",
            },
            playabilityStatus: "OK",
          };
        }
      }
    } catch {
      /* try next mirror */
    }
  }
  return null;
}

// ── visitorData cache ─────────────────────────────────────────────────────────

let _cachedVisitorData: string | null = null;
let _visitorDataExpiresAt = 0;
const VISITOR_DATA_TTL_MS = 4 * 60 * 60 * 1000;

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
  } catch { /* fall through */ }
  return "";
}

// ── Server-side OAuth token ───────────────────────────────────────────────────
// Set YOUTUBE_SERVER_TOKEN=<refresh_token> in Vercel env vars.
// Get the refresh_token by logging in once through the app and reading the
// session (temporarily log it), or use the /api/auth/poll response.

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
    if (!res.ok) { console.error(`[Player] Server token refresh HTTP ${res.status}`); return null; }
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

  // Attach the OAuth token ONLY to TV-family clients — that is what the
  // TV device-code OAuth client (861556708454-...) is authorised for.
  if (accessToken && TV_OAUTH_CLIENTS.has(clientKey)) {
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
      console.warn(`[Player] ${videoId}: no OAuth token — set YOUTUBE_SERVER_TOKEN in Vercel env vars`);
    }

    // ── Authenticated path: TV OAuth token + TVHTML5 clients ─────────────────
    if (accessToken) {
      // Strategy 1: TVHTML5 — the correct client for the TV device-code OAuth token
      try {
        const result = await fetchPlayer(videoId, "TVHTML5", { accessToken });
        if (result.stream && result.playabilityStatus === "OK") {
          incrementPrimarySuccess();
          console.log(`[Player] ${videoId}: TVHTML5 OK — "${result.song.title}" (${result.stream.bitrate ?? "HLS"}bps)`);
          return NextResponse.json(result);
        }
        console.warn(`[Player] ${videoId}: TVHTML5 status=${result.playabilityStatus}`);
      } catch (err) {
        console.warn(`[Player] ${videoId}: TVHTML5 failed: ${err instanceof Error ? err.message : err}`);
      }

      // Strategy 2: TVHTML5_SIMPLY_EMBEDDED with token
      try {
        const result = await fetchPlayer(videoId, "TVHTML5_SIMPLY_EMBEDDED", { accessToken });
        if (result.stream && result.playabilityStatus === "OK") {
          console.log(`[Player] ${videoId}: TVHTML5_SIMPLY_EMBEDDED (auth) OK — "${result.song.title}"`);
          return NextResponse.json(result);
        }
        console.warn(`[Player] ${videoId}: TVHTML5_SIMPLY_EMBEDDED (auth) status=${result.playabilityStatus}`);
      } catch (err) {
        console.warn(`[Player] ${videoId}: TVHTML5_SIMPLY_EMBEDDED (auth) failed: ${err instanceof Error ? err.message : err}`);
      }
    }

    // ── Unauthenticated fallback path ─────────────────────────────────────────
    incrementFallback();

    try {
      const result = await fetchPlayer(videoId, "TVHTML5_SIMPLY_EMBEDDED");
      if (result.stream && result.playabilityStatus === "OK") {
        console.log(`[Player] ${videoId}: TVHTML5_SIMPLY_EMBEDDED (unauth) OK`);
        return NextResponse.json(result);
      }
      console.warn(`[Player] ${videoId}: TVHTML5_SIMPLY_EMBEDDED (unauth) status=${result.playabilityStatus}`);
    } catch (err) {
      console.warn(`[Player] ${videoId}: TVHTML5_SIMPLY_EMBEDDED (unauth) failed: ${err instanceof Error ? err.message : err}`);
    }

    try {
      const result = await fetchPlayer(videoId, "ANDROID");
      if (result.stream && result.playabilityStatus === "OK") {
        console.log(`[Player] ${videoId}: ANDROID OK`);
        return NextResponse.json(result);
      }
      console.warn(`[Player] ${videoId}: ANDROID status=${result.playabilityStatus}`);
    } catch (err) {
      console.warn(`[Player] ${videoId}: ANDROID failed: ${err instanceof Error ? err.message : err}`);
    }

    try {
      const visitorData = await getVisitorData().catch(() => "");
      const result = await fetchPlayer(videoId, "ANDROID_VR", { visitorData: visitorData || undefined });
      if (result.stream && result.playabilityStatus === "OK") {
        console.log(`[Player] ${videoId}: ANDROID_VR OK`);
        return NextResponse.json(result);
      }
      console.warn(`[Player] ${videoId}: ANDROID_VR status=${result.playabilityStatus}`);
    } catch (err) {
      console.warn(`[Player] ${videoId}: ANDROID_VR failed: ${err instanceof Error ? err.message : err}`);
    }

    try {
      const result = await fetchPlayer(videoId, "ANDROID_MUSIC");
      if (result.stream && result.playabilityStatus === "OK") {
        console.log(`[Player] ${videoId}: ANDROID_MUSIC OK`);
        return NextResponse.json(result);
      }
      console.warn(`[Player] ${videoId}: ANDROID_MUSIC status=${result.playabilityStatus}`);
    } catch (err) {
      console.warn(`[Player] ${videoId}: ANDROID_MUSIC failed: ${err instanceof Error ? err.message : err}`);
    }

    try {
      const result = await fetchPlayer(videoId, "IOS");
      if (result.stream && result.playabilityStatus === "OK") {
        console.log(`[Player] ${videoId}: IOS OK (HLS)`);
        return NextResponse.json(result);
      }
      console.warn(`[Player] ${videoId}: IOS status=${result.playabilityStatus}`);
    } catch (err) {
      console.warn(`[Player] ${videoId}: IOS failed: ${err instanceof Error ? err.message : err}`);
    }

    // ── Public mirror fallback path ──────────────────────────────────────────
    try {
      const mirrorResult = await fetchPublicMirrorStream(videoId);
      if (mirrorResult?.stream) {
        return NextResponse.json(mirrorResult);
      }
    } catch (err) {
      console.warn(`[Player] ${videoId}: Public mirror fallback failed: ${err instanceof Error ? err.message : err}`);
    }

    return NextResponse.json({
      song: { id: videoId, videoId, title: "Unavailable", artists: [], duration: "0" },
      stream: null,
      playabilityStatus: "ERROR",
      error: "All player strategies failed",
    });
  } catch (error) {
    console.error(`[Player] Unhandled error for ${videoId}:`, error);
    return NextResponse.json({
      song: { id: videoId, videoId, title: "Error", artists: [], duration: "0" },
      stream: null,
      playabilityStatus: "ERROR",
      error: error instanceof Error ? error.message : "Failed to resolve stream",
    });
  }
}
