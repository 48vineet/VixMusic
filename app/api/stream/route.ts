import { MWEB_USER_AGENT } from "@/lib/innertube/constants";
import { poTokenMinter } from "@/lib/potoken";
import { scrubAdFields } from "@/lib/response-scrubber";
import { NextResponse } from "next/server";
import * as vm from "node:vm";
import Innertube, { Platform } from "youtubei.js";

const origFetch = globalThis.fetch.bind(globalThis);
let fetchPatched = false;
function patchFetchForScrubbing() {
  if (fetchPatched) return;
  fetchPatched = true;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const resp = await origFetch(input, init);
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (!url.includes("/youtubei/v1/")) return resp;
    try {
      const text = await resp.text();
      const scrubbed = JSON.stringify(scrubAdFields(JSON.parse(text)));
      return new Response(scrubbed, { status: resp.status, statusText: resp.statusText, headers: resp.headers });
    } catch {
      return resp;
    }
  };
}

/**
 * Resolves and proxies YouTube audio streams via youtubei.js (Option A).
 *
 * Modes:
 *   - GET /api/stream?videoId=<id>              -> Streams audio bytes directly (with Range support)
 *   - GET /api/stream?videoId=<id>&mode=json    -> Returns JSON { song, stream, playabilityStatus }
 *   - GET /api/stream?videoId=<id>&mode=redirect-> 302 redirect to resolved googlevideo URL
 *   - GET /api/stream?url=<url>&client=<client> -> Legacy direct URL proxy mode
 *
 * Resolved stream URLs are cached in memory for 5 minutes.
 * Audio data is downloaded in full and served with Range support from buffer.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ── 5-Minute Stream URL Cache ───────────────────────────────────────────────

interface CachedStream {
  url: string;
  mimeType: string;
  bitrate: number;
  title: string;
  author: string;
  duration: number;
  thumbnailUrl?: string;
  client: string;
  expiresAt: number;
}

const STREAM_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const STREAM_CACHE_MAX_ENTRIES = 250;
const streamCache = new Map<string, CachedStream>();

function getCachedStream(videoId: string): CachedStream | null {
  const entry = streamCache.get(videoId);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    streamCache.delete(videoId);
    return null;
  }
  return entry;
}

function setCachedStream(
  videoId: string,
  entry: Omit<CachedStream, "expiresAt">,
): CachedStream {
  if (streamCache.size >= STREAM_CACHE_MAX_ENTRIES) {
    const oldestKey = streamCache.keys().next().value;
    if (oldestKey) streamCache.delete(oldestKey);
  }
  const cached: CachedStream = {
    ...entry,
    expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
  };
  streamCache.set(videoId, cached);
  return cached;
}

// ── Audio Buffer Cache ───────────────────────────────────────────────────────
// Caches fully-downloaded audio data so repeated plays/seeking don't re-download.
// Limited to avoid excessive memory use (~3MB per track, max 10 tracks = ~30MB).

interface AudioBuffer {
  data: Uint8Array;
  mimeType: string;
  expiresAt: number;
}

const AUDIO_BUFFER_MAX_ENTRIES = 10;
const AUDIO_BUFFER_TTL_MS = 10 * 60 * 1000; // 10 minutes
const audioBuffers = new Map<string, AudioBuffer>();

function getAudioBuffer(videoId: string): AudioBuffer | null {
  const entry = audioBuffers.get(videoId);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    audioBuffers.delete(videoId);
    return null;
  }
  return entry;
}

function setAudioBuffer(
  videoId: string,
  data: Uint8Array,
  mimeType: string,
): void {
  if (audioBuffers.size >= AUDIO_BUFFER_MAX_ENTRIES) {
    const oldestKey = audioBuffers.keys().next().value;
    if (oldestKey) audioBuffers.delete(oldestKey);
  }
  audioBuffers.set(videoId, {
    data,
    mimeType,
    expiresAt: Date.now() + AUDIO_BUFFER_TTL_MS,
  });
}

// ── youtubei.js Runtime & Client Initialization ──────────────────────────────

let runtimeReady = false;
let innertubePromise: Promise<Innertube> | null = null;
let cachedInnertubeKey = "";

function evaluatePlayerScript(data: {
  output: string;
}): Record<string, unknown> {
  const sandbox: Record<string, unknown> = {
    console,
    URL,
    URLSearchParams,
    Array,
    ArrayBuffer,
    Boolean,
    Date,
    Error,
    JSON,
    Map,
    Math,
    Number,
    Object,
    Promise,
    RangeError,
    RegExp,
    Set,
    String,
    Symbol,
    TypeError,
    Uint8Array,
    WeakMap,
    WeakSet,
    clearInterval,
    clearTimeout,
    decodeURIComponent,
    encodeURIComponent,
    parseFloat,
    parseInt,
    setInterval,
    setTimeout,
  };

  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.document = {};
  sandbox.navigator = { userAgent: "node" };
  sandbox.atob = (val: string) => Buffer.from(val, "base64").toString("binary");
  sandbox.btoa = (val: string) => Buffer.from(val, "binary").toString("base64");

  const context = vm.createContext(sandbox);
  const script = new vm.Script(
    `${data.output}\nthis.__ytiExports = exportedVars;`,
    {
      filename: "youtubei-player.js",
    },
  );
  script.runInContext(context, { timeout: 5_000 });

  const exports = context.__ytiExports as Record<string, unknown> | undefined;
  if (!exports || typeof exports !== "object") {
    throw new Error("youtubei.js player evaluation returned no exports");
  }
  return exports;
}

function getInnertube(
  visitorData?: string,
  poToken?: string,
): Promise<Innertube> {
  if (!runtimeReady) {
    if (!Platform.shim?.eval) {
      Platform.load({
        ...Platform.shim,
        eval: evaluatePlayerScript,
      });
    }
    runtimeReady = true;
  }

  const key = `${visitorData ?? ""}:${poToken ?? ""}`;
  if (!innertubePromise || cachedInnertubeKey !== key) {
    cachedInnertubeKey = key;
    innertubePromise = Innertube.create({
      retrieve_player: true,
      generate_session_locally: true,
      ...(visitorData ? { visitor_data: visitorData } : {}),
      ...(poToken ? { po_token: poToken } : {}),
    }).catch((err) => {
      innertubePromise = null;
      cachedInnertubeKey = "";
      throw err;
    });
  }

  return innertubePromise;
}

// ── Stream Resolution via youtubei.js ────────────────────────────────────────

// IOS first — it's the only client that returns direct URLs from server IPs.
// WEB/MWEB are SABR-only, TV/ANDROID_VR require login.
const CLIENT_FALLBACK_ORDER = [
  "IOS",
  "WEB",
  "MWEB",
  "TV",
  "ANDROID_VR",
] as const;

async function resolveAudioStream(videoId: string): Promise<CachedStream> {
  patchFetchForScrubbing();
  const cached = getCachedStream(videoId);
  if (cached) return cached;

  const tokens = await poTokenMinter
    .getTokensForPlayer(videoId)
    .catch(() => null);
  const yt = await getInnertube(tokens?.visitorData, tokens?.playerPoToken);
  const errors: string[] = [];

  for (const client of CLIENT_FALLBACK_ORDER) {
    try {
      console.log(`[Stream] trying client=${client} for ${videoId}`);
      const info = await yt.getBasicInfo(videoId, { client });
      const status = info.playability_status?.status;

      if (status !== "OK") {
        const reason = info.playability_status?.reason ?? "no reason given";
        errors.push(
          `${client}: status=${status ?? "UNPLAYABLE"} reason="${reason}"`,
        );
        console.log(`[Stream] ${client} failed: ${status} — ${reason}`);
        continue;
      }

      const audioFormats = [
        ...(info.streaming_data?.adaptive_formats ?? []),
        ...(info.streaming_data?.formats ?? []),
      ]
        .filter(
          (f) =>
            f.has_audio &&
            !f.has_video &&
            !f.is_type_otf &&
            !f.fair_play_key_uri &&
            !f.drm_track_type &&
            !f.drm_families?.length &&
            f.mime_type.toLowerCase().startsWith("audio/") &&
            Boolean(f.url || f.signature_cipher || f.cipher),
        )
        .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));

      const best = audioFormats[0];
      if (!best) {
        const hasSabr = Boolean(info.streaming_data?.server_abr_streaming_url);
        const totalFormats =
          (info.streaming_data?.adaptive_formats ?? []).length +
          (info.streaming_data?.formats ?? []).length;
        const msg = hasSabr
          ? `${client}: SABR-only (no direct URLs)`
          : `${client}: 0 audio formats out of ${totalFormats} total`;
        errors.push(msg);
        console.log(`[Stream] ${client} failed: ${msg}`);
        continue;
      }

      const decipheredUrl = await best.decipher(yt.session.player);
      if (!decipheredUrl) {
        errors.push(`${client}: decipher returned empty/null URL`);
        console.log(`[Stream] ${client} failed: decipher returned nothing`);
        continue;
      }
      console.log(
        `[Stream] ${client} decipher OK, URL length=${decipheredUrl.length}`,
      );

      let streamUrl = decipheredUrl;
      if (tokens?.streamPoToken) {
        const parsedUrl = new URL(decipheredUrl);
        if (!parsedUrl.searchParams.has("pot")) {
          parsedUrl.searchParams.set("pot", tokens.streamPoToken);
          streamUrl = parsedUrl.toString();
        }
      }

      const basic = info.basic_info;
      console.log(`[Stream] ${client} resolved OK`);
      return setCachedStream(videoId, {
        url: streamUrl,
        mimeType: best.mime_type.split(";")[0] || "audio/mp4",
        bitrate: best.bitrate ?? 0,
        title: basic.title ?? "Unknown Track",
        author: basic.author ?? "Unknown Artist",
        duration: basic.duration ?? 0,
        thumbnailUrl: basic.thumbnail?.at(-1)?.url,
        client,
      });
    } catch (err) {
      errors.push(
        `${client}: ${err instanceof Error ? err.message : String(err)}`,
      );
      console.log(
        `[Stream] ${client} threw:`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  throw new Error(errors.join(" | ") || "Failed to resolve audio stream");
}

// ── Full File Download ───────────────────────────────────────────────────────
// Downloads the entire audio file in one request (no Range header).
// googlevideo serves full files reliably without Range — it's only Range requests
// that get limited (especially for IOS URLs which allow only one range per URL).

async function downloadFullAudio(
  url: string,
  clientParam: string,
): Promise<{ data: Uint8Array; mimeType: string }> {
  const { userAgent, origin, referer } = resolveClientProfile(clientParam);

  const headers: Record<string, string> = {
    "User-Agent": userAgent,
    Accept: "*/*",
    "Accept-Encoding": "identity",
  };
  if (origin) headers["Origin"] = origin;
  if (referer) headers["Referer"] = referer;
  // NO Range header — fetch the complete file

  console.log(`[Stream] downloading full audio for client=${clientParam}`);
  const resp = await fetch(url, { headers, redirect: "follow" });

  if (!resp.ok) {
    const body = await resp.text().catch(() => "");
    console.error(
      `[Stream] download failed (${resp.status}):`,
      body.slice(0, 200),
    );
    throw new Error(`download failed: ${resp.status}`);
  }

  const ct = resp.headers.get("content-type") ?? "";
  if (
    !ct.includes("audio") &&
    !ct.includes("video") &&
    !ct.includes("octet-stream") &&
    !ct.includes("mp4")
  ) {
    const preview = await resp.text().catch(() => "");
    console.error(`[Stream] download got non-audio content-type: ${ct}`);
    console.error(`[Stream] preview:`, preview.slice(0, 300));
    throw new Error(`unexpected content-type: ${ct}`);
  }

  const data = new Uint8Array(await resp.arrayBuffer());
  console.log(
    `[Stream] downloaded ${data.length} bytes (${(data.length / 1024 / 1024).toFixed(1)} MB)`,
  );
  return { data, mimeType: ct.split(";")[0] || "audio/mp4" };
}

// ── Serve Audio From Buffer With Range Support ───────────────────────────────
// Serves the cached audio buffer, honoring Range headers for seeking.

function serveFromBuffer(
  buffer: AudioBuffer,
  rangeHeader: string | null,
): Response {
  const totalSize = buffer.data.length;

  // No Range requested — serve full file
  if (!rangeHeader) {
    const headers = new Headers();
    headers.set("Content-Type", buffer.mimeType);
    headers.set("Content-Length", String(totalSize));
    headers.set("Accept-Ranges", "bytes");
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Cache-Control", "private, max-age=600");
    return new NextResponse(buffer.data as BodyInit, { status: 200, headers });
  }

  // Parse Range header
  const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
  if (!match) {
    return new NextResponse(buffer.data as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": buffer.mimeType,
        "Content-Length": String(totalSize),
        "Accept-Ranges": "bytes",
      },
    });
  }

  const start = parseInt(match[1], 10);
  const end = match[2] ? parseInt(match[2], 10) : totalSize - 1;

  if (start >= totalSize) {
    return new NextResponse(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${totalSize}` },
    });
  }

  const actualEnd = Math.min(end, totalSize - 1);
  const slice = buffer.data.slice(start, actualEnd + 1);

  const headers = new Headers();
  headers.set("Content-Type", buffer.mimeType);
  headers.set("Content-Length", String(slice.length));
  headers.set("Content-Range", `bytes ${start}-${actualEnd}/${totalSize}`);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Cache-Control", "private, max-age=600");

  return new NextResponse(slice as BodyInit, { status: 206, headers });
}

// ── Upstream Audio Proxy Helper (legacy direct URL mode) ─────────────────────

async function proxyUpstreamStream(
  url: string,
  clientParam: string,
  rangeHeader: string | null,
  fallbackMimeType?: string,
): Promise<Response> {
  const { userAgent, origin, referer } = resolveClientProfile(clientParam);

  const headers: Record<string, string> = {
    "User-Agent": userAgent,
    Accept: "*/*",
    "Accept-Encoding": "identity",
  };
  if (origin) headers["Origin"] = origin;
  if (referer) headers["Referer"] = referer;
  if (rangeHeader) headers["Range"] = rangeHeader;

  const resp = await fetch(url, { headers, redirect: "follow" });

  if (!resp.ok && resp.status !== 206) {
    console.error(`[Stream] legacy proxy upstream ${resp.status}`);
    return new NextResponse(`Stream unavailable (${resp.status})`, {
      status: resp.status,
    });
  }

  const resHeaders = new Headers();
  const ct = resp.headers.get("content-type") ?? fallbackMimeType;
  if (ct) resHeaders.set("Content-Type", ct);
  const cl = resp.headers.get("content-length");
  if (cl) resHeaders.set("Content-Length", cl);
  const cr = resp.headers.get("content-range");
  if (cr) resHeaders.set("Content-Range", cr);
  resHeaders.set("Accept-Ranges", "bytes");
  resHeaders.set("Access-Control-Allow-Origin", "*");

  return new NextResponse(resp.body, {
    status: resp.status,
    headers: resHeaders,
  });
}

// ── GET Handler ──────────────────────────────────────────────────────────────

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const videoId = searchParams.get("videoId");
  const mode = searchParams.get("mode");
  const rawUrl = searchParams.get("url");
  const clientParam = searchParams.get("client") ?? "";

  // Legacy direct URL proxy mode
  if (!videoId && rawUrl) {
    try {
      return await proxyUpstreamStream(
        rawUrl,
        clientParam,
        request.headers.get("range"),
      );
    } catch (error) {
      console.error("[Stream] Proxy error:", error);
      return new NextResponse("Stream proxy failed", { status: 502 });
    }
  }

  if (!videoId) {
    return NextResponse.json(
      { error: "videoId or url query parameter is required" },
      { status: 400 },
    );
  }

  try {
    const resolved = await resolveAudioStream(videoId);

    if (mode === "json") {
      return NextResponse.json({
        song: {
          id: videoId,
          videoId,
          title: resolved.title,
          artists: resolved.author ? [{ id: "", name: resolved.author }] : [],
          duration: String(resolved.duration),
          thumbnailUrl: resolved.thumbnailUrl,
          explicit: false,
          isMusicVideo: false,
        },
        stream: {
          url: resolved.url,
          mimeType: resolved.mimeType,
          bitrate: resolved.bitrate,
          clientName: resolved.client,
        },
        playabilityStatus: "OK",
      });
    }

    if (mode === "redirect") {
      return NextResponse.redirect(resolved.url, 302);
    }

    // Default: download full audio and serve with Range support
    const rangeHeader = request.headers.get("range");

    // Check if we already have the audio buffered
    let buffer = getAudioBuffer(videoId);

    if (!buffer) {
      // Download the full file (no Range header — reliable for all clients)
      const downloaded = await downloadFullAudio(resolved.url, resolved.client);
      setAudioBuffer(videoId, downloaded.data, downloaded.mimeType);
      buffer = audioBuffers.get(videoId)!;
    }

    // Serve from buffer with proper Range handling
    return serveFromBuffer(buffer, rangeHeader);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to resolve audio stream";
    console.error(`[Stream] ${videoId}:`, message);
    return NextResponse.json(
      {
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
        error: message,
      },
      { status: 502 },
    );
  }
}

// ── Client profile resolution ─────────────────────────────────────────────────

function resolveClientProfile(clientParam: string): {
  userAgent: string;
  origin?: string;
  referer?: string;
} {
  const c = clientParam.toUpperCase();

  if (c.includes("ANDROID_VR")) {
    return {
      userAgent:
        "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1; Cronet/112.0.5615.101)",
    };
  }
  if (c.includes("WEB_REMIX")) {
    return {
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0",
      origin: "https://music.youtube.com",
      referer: "https://music.youtube.com/",
    };
  }
  if (c.includes("WEB") && !c.includes("MWEB")) {
    return {
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      origin: "https://www.youtube.com",
      referer: "https://www.youtube.com/",
    };
  }
  if (c.includes("MWEB")) {
    return {
      userAgent: MWEB_USER_AGENT,
      origin: "https://m.youtube.com",
      referer: "https://m.youtube.com/",
    };
  }
  if (c.includes("TV") && !c.includes("SIMPLY_EMBEDDED")) {
    return {
      userAgent:
        "Mozilla/5.0 (SMART-TV; Linux; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      origin: "https://www.youtube.com",
      referer: "https://www.youtube.com/",
    };
  }
  if (c.includes("ANDROID_MUSIC")) {
    return {
      userAgent:
        "com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 14; Pixel 8 Pro)",
    };
  }
  if (c.includes("IOS")) {
    return {
      userAgent:
        "com.google.ios.youtube/20.49.4 (iPhone16,2; U; CPU iOS 18_2_1 like Mac OS X;)",
    };
  }
  if (c.includes("ANDROID")) {
    return {
      userAgent:
        "com.google.android.youtube/20.49.37 (Linux; U; Android 14; en_US; Pixel 8 Pro)",
    };
  }
  return {
    userAgent:
      "Mozilla/5.0 (CrKey armv7l 1.5.44178) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  };
}
