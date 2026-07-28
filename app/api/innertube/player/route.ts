import { getAccessToken, getSession } from "@/lib/auth/session";
import { DEFAULT_SIGNATURE_TIMESTAMP } from "@/lib/innertube/constants";
import type { ParsedPlayerResponse } from "@/lib/innertube/types";
import {
  incrementFallback,
  incrementPrimarySuccess,
} from "@/lib/player/fallback-stats";
import { PoTokenMinter } from "@/lib/potoken";
import { NextResponse } from "next/server";

/**
 * Player route — stream URL resolution with fast parallel mirror failover.
 */

// ── Per-client config ─────────────────────────────────────────────────────────

const CLIENTS = {
  TVHTML5: {
    context: {
      clientName: "TVHTML5",
      clientVersion: "7.20250115.10.00",
    },
    headers: {
      "User-Agent":
        "Mozilla/5.0 (SMART-TV; Linux; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "X-YouTube-Client-Name": "7",
      "X-YouTube-Client-Version": "7.20250115.10.00",
      Origin: "https://www.youtube.com",
      Referer: "https://www.youtube.com/",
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
      "User-Agent":
        "Mozilla/5.0 (CrKey armv7l 1.5.44178) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "X-YouTube-Client-Name": "85",
      "X-YouTube-Client-Version": "2.0",
      Origin: "https://www.youtube.com",
      Referer: "https://www.youtube.com/",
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
      "User-Agent":
        "com.google.android.youtube/20.49.37 (Linux; U; Android 14; en_US; Pixel 8 Pro)",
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
      "User-Agent":
        "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1; Cronet/112.0.5615.101)",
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
      "User-Agent":
        "com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 14; Pixel 8 Pro)",
      "X-YouTube-Client-Name": "21",
      "X-YouTube-Client-Version": "7.27.52",
    },
    endpoint: "https://music.youtube.com/youtubei/v1/player?prettyPrint=false",
    extra: {},
  },

  WEB_REMIX: {
    context: {
      clientName: "WEB_REMIX",
      clientVersion: "1.20260213.01.00",
      platform: "DESKTOP",
      hl: "en",
      gl: "US",
    },
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0",
      "X-Goog-Api-Format-Version": "1",
      "X-YouTube-Client-Name": "67",
      "X-YouTube-Client-Version": "1.20260213.01.00",
      "X-Origin": "https://music.youtube.com",
      Referer: "https://music.youtube.com/",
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
      "User-Agent":
        "com.google.ios.youtube/20.49.4 (iPhone16,2; U; CPU iOS 18_2_1 like Mac OS X;)",
      "X-YouTube-Client-Name": "5",
      "X-YouTube-Client-Version": "20.49.4",
    },
    endpoint: "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
    extra: {},
  },
} as const;

// ── Public mirror fallbacks queried in parallel via Promise.any ───────────────
const MIRROR_ENDPOINTS = [
  "https://pipedapi.kavin.rocks/streams/",
  "https://api.piped.video/streams/",
  "https://pipedapi.drgns.space/streams/",
  "https://pipedapi.mha.fi/streams/",
  "https://inv.tux.pizza/api/v1/videos/",
  "https://invidious.nerdvpn.de/api/v1/videos/",
  "https://invidious.drgns.space/api/v1/videos/",
];

async function fetchPublicMirrorStream(
  videoId: string,
): Promise<ParsedPlayerResponse | null> {
  const requests = MIRROR_ENDPOINTS.map(async (endpoint) => {
    const res = await fetch(`${endpoint}${videoId}`, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
      signal: AbortSignal.timeout(4_500),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as Record<string, unknown>;

    // Piped format
    if (Array.isArray(data.audioStreams) && data.audioStreams.length > 0) {
      const audioStreams = (
        data.audioStreams as Array<{
          url?: string;
          mimeType?: string;
          bitrate?: number;
        }>
      )
        .filter((s) => s.url)
        .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
      const best = audioStreams[0];
      if (best?.url) {
        return {
          song: {
            id: videoId,
            videoId,
            title: (data.title as string) ?? "Track",
            artists: data.uploader
              ? [{ id: "", name: data.uploader as string }]
              : [],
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
        } as ParsedPlayerResponse;
      }
    }

    // Invidious format
    if (
      Array.isArray(data.adaptiveFormats) &&
      data.adaptiveFormats.length > 0
    ) {
      const audioFormats = (
        data.adaptiveFormats as Array<{
          url?: string;
          type?: string;
          bitrate?: string | number;
        }>
      )
        .filter(
          (s) =>
            s.url &&
            (s.type?.startsWith("audio/") ||
              s.type?.includes("opus") ||
              s.type?.includes("m4a")),
        )
        .sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
      const best = audioFormats[0];
      if (best?.url) {
        return {
          song: {
            id: videoId,
            videoId,
            title: (data.title as string) ?? "Track",
            artists: data.author
              ? [{ id: "", name: data.author as string }]
              : [],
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
        } as ParsedPlayerResponse;
      }
    }

    throw new Error("No stream found");
  });

  try {
    return await Promise.any(requests);
  } catch {
    return null;
  }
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
            client: {
              clientName: "WEB_REMIX",
              clientVersion: "1.20260213.01.00",
              gl: "US",
              hl: "en",
            },
          },
          browseId: "FEmusic_home",
        }),
        signal: AbortSignal.timeout(5_000),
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
    /* fall through */
  }
  return "";
}

// ── Server-side OAuth token ───────────────────────────────────────────────────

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
        client_id:
          process.env.YOUTUBE_CLIENT_ID ??
          "861556708454-d6dlm3lh05idd8npek18k6be8ba3oc68.apps.googleusercontent.com",
        client_secret:
          process.env.YOUTUBE_CLIENT_SECRET ?? "SboVhoG9s0rNafixCSGGKXAT",
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!data.access_token) return null;
    _serverAccessToken = data.access_token;
    _serverTokenExpiresAt = Date.now() + (data.expires_in ?? 3600) * 1000;
    return _serverAccessToken;
  } catch {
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
  const streamingData = data.streamingData as
    | Record<string, unknown>
    | undefined;

  const allFormats = [
    ...((streamingData?.adaptiveFormats as Array<Record<string, unknown>>) ??
      []),
    ...((streamingData?.formats as Array<Record<string, unknown>>) ?? []),
  ];

  const audioFormats = allFormats
    .filter((f) => (f.mimeType as string)?.startsWith("audio/") && f.url)
    .sort(
      (a, b) => ((b.bitrate as number) ?? 0) - ((a.bitrate as number) ?? 0),
    );

  const bestFormat = audioFormats[0] as
    | { url: string; mimeType: string; bitrate: number }
    | undefined;
  const hlsUrl = streamingData?.hlsManifestUrl as string | undefined;
  const streamUrl = bestFormat?.url ?? hlsUrl ?? null;

  const thumbnails = videoDetails?.thumbnail
    ? ((videoDetails.thumbnail as Record<string, unknown>).thumbnails as Array<{
        url: string;
      }>)
    : undefined;

  return {
    song: {
      id: videoId,
      videoId,
      title: (videoDetails?.title as string) ?? "Unknown Track",
      artists: (videoDetails?.author as string)
        ? [
            {
              id: (videoDetails?.channelId as string) ?? "",
              name: videoDetails?.author as string,
            },
          ]
        : [],
      duration: (videoDetails?.lengthSeconds as string) ?? "0",
      thumbnailUrl: thumbnails?.slice(-1)[0]?.url as string | undefined,
      explicit: false,
      isMusicVideo: false,
    },
    stream: streamUrl
      ? {
          url: streamUrl,
          mimeType:
            bestFormat?.mimeType ??
            (hlsUrl ? "application/x-mpegURL" : undefined),
          bitrate: bestFormat?.bitrate,
          clientName,
        }
      : null,
    expiresInSeconds: streamingData?.expiresInSeconds as number | undefined,
    playabilityStatus,
  };
}

function appendStreamPoToken(
  streamUrl: string,
  streamPoToken?: string,
): string {
  if (!streamPoToken || !streamUrl.includes("googlevideo.com")) {
    return streamUrl;
  }

  const url = new URL(streamUrl);
  if (!url.searchParams.has("pot")) {
    url.searchParams.set("pot", streamPoToken);
  }
  return url.toString();
}

// ── Generic player fetcher ────────────────────────────────────────────────────

type ClientKey = keyof typeof CLIENTS;

async function fetchPlayer(
  videoId: string,
  clientKey: ClientKey,
  options: {
    visitorData?: string;
    accessToken?: string;
    poToken?: string;
  } = {},
): Promise<ParsedPlayerResponse> {
  const cfg = CLIENTS[clientKey];
  const { visitorData, accessToken, poToken } = options;

  const clientCtx: Record<string, unknown> = { ...cfg.context };
  if (visitorData) clientCtx.visitorData = visitorData;

  const bodyObj: Record<string, unknown> = {
    context: { client: clientCtx },
    videoId,
    contentCheckOk: true,
    racyCheckOk: true,
    ...(poToken ? { serviceIntegrityDimensions: { poToken } } : {}),
    ...(clientKey === "WEB_REMIX"
      ? {
          playlistId: null,
          playbackContext: {
            contentPlaybackContext: {
              signatureTimestamp: DEFAULT_SIGNATURE_TIMESTAMP ?? 20632,
            },
          },
          request: { internalExperimentFlags: [], useSsl: true },
          user: { lockedSafetyMode: false },
        }
      : {}),
    ...("extra" in cfg ? cfg.extra : {}),
  };

  const reqHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...cfg.headers,
  };

  if (visitorData) reqHeaders["X-Goog-Visitor-Id"] = visitorData;

  if (accessToken) {
    reqHeaders["Authorization"] = `Bearer ${accessToken}`;
    reqHeaders["X-Goog-AuthUser"] = "0";
  }

  const response = await fetch(cfg.endpoint, {
    method: "POST",
    headers: reqHeaders,
    body: JSON.stringify(bodyObj),
    signal: AbortSignal.timeout(6_000),
  });

  if (!response.ok)
    throw new Error(`${clientKey} API returned ${response.status}`);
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
    const session = await getSession().catch(() => null);
    const userToken = await getAccessToken().catch(() => null);
    const accessToken = userToken ?? (await getServerToken());
    const poTokenMinter = PoTokenMinter.getInstance();
    const playerTokens = await poTokenMinter
      .getTokensForPlayer(videoId, session?.visitorData)
      .catch(() => null);
    const visitorData = playerTokens?.visitorData ?? session?.visitorData;

    // 1. Authenticated / tokenized path: WEB_REMIX with per-video PoToken
    if (playerTokens?.playerPoToken) {
      try {
        const result = await fetchPlayer(videoId, "WEB_REMIX", {
          visitorData,
          poToken: playerTokens.playerPoToken,
        });
        if (result.stream && result.playabilityStatus === "OK") {
          result.stream.url = appendStreamPoToken(
            result.stream.url,
            playerTokens.streamPoToken,
          );
          incrementPrimarySuccess();
          return NextResponse.json(result);
        }
      } catch {
        /* fall through */
      }
    }

    // 2. Authenticated path: TV OAuth token
    if (accessToken) {
      for (const clientKey of ["TVHTML5", "TVHTML5_SIMPLY_EMBEDDED"] as const) {
        try {
          const result = await fetchPlayer(videoId, clientKey, {
            visitorData,
            accessToken,
          });
          if (result.stream && result.playabilityStatus === "OK") {
            result.stream.url = appendStreamPoToken(result.stream.url);
            incrementPrimarySuccess();
            return NextResponse.json(result);
          }
        } catch {
          /* try next */
        }
      }
    }

    // 3. Unauthenticated path: Parallel Fast Mirrors (Piped / Invidious)
    incrementFallback();

    try {
      const mirrorResult = await fetchPublicMirrorStream(videoId);
      if (mirrorResult?.stream && mirrorResult.playabilityStatus === "OK") {
        console.log(
          `[Player] ${videoId}: Fast parallel mirror succeeded (${mirrorResult.stream.clientName})`,
        );
        mirrorResult.stream.url = appendStreamPoToken(mirrorResult.stream.url);
        return NextResponse.json(mirrorResult);
      }
    } catch {
      /* fallback to local clients */
    }

    // 4. Fallback: Local InnerTube clients
    const fallbackVisitorData =
      visitorData ?? (await getVisitorData().catch(() => ""));
    for (const clientKey of [
      "TVHTML5_SIMPLY_EMBEDDED",
      "ANDROID",
      "ANDROID_VR",
      "ANDROID_MUSIC",
      "IOS",
    ] as const) {
      try {
        const result = await fetchPlayer(videoId, clientKey, {
          visitorData: fallbackVisitorData || undefined,
        });
        if (result.stream && result.playabilityStatus === "OK") {
          result.stream.url = appendStreamPoToken(result.stream.url);
          return NextResponse.json(result);
        }
      } catch {
        /* try next */
      }
    }

    return NextResponse.json({
      song: {
        id: videoId,
        videoId,
        title: "Unavailable",
        artists: [],
        duration: "0",
        explicit: false,
        isMusicVideo: false,
      },
      stream: null,
      playabilityStatus: "ERROR",
      error: "All player strategies failed",
    });
  } catch (error) {
    return NextResponse.json({
      song: {
        id: videoId,
        videoId,
        title: "Error",
        artists: [],
        duration: "0",
        explicit: false,
        isMusicVideo: false,
      },
      stream: null,
      playabilityStatus: "ERROR",
      error:
        error instanceof Error ? error.message : "Failed to resolve stream",
    });
  }
}
