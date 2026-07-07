import { NextResponse } from "next/server";

/**
 * Proxies YouTube audio streams to the browser.
 *
 * Why this is required:
 *   1. googlevideo.com URLs are IP-locked to the Vercel function that fetched them.
 *      Direct browser requests come from a different IP → 403 Forbidden.
 *   2. YouTube requires the correct User-Agent for each client type or it returns 403.
 *   3. Range requests must be forwarded so the browser can seek.
 *
 * Vercel limits:
 *   - Serverless function response body: 4.5 MB (Hobby) / unlimited (Pro streaming)
 *   - We stream the response body directly without buffering to avoid the limit.
 */

export const dynamic = "force-dynamic";

// IOS: bounded range required — YouTube returns 403 on open-ended ranges for IOS URLs
const IOS_MAX_CHUNK = 1_048_576; // 1 MB

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const url = searchParams.get("url");
  const clientParam = searchParams.get("client") ?? "";

  if (!url) {
    return NextResponse.json({ error: "url is required" }, { status: 400 });
  }

  try {
    const streamUrl = new URL(url);
    // clen is the total file size — YouTube includes it in the URL params
    const clen = streamUrl.searchParams.get("clen");
    const totalSize = clen ? parseInt(clen, 10) : undefined;

    const { userAgent, isIOS } = resolveClientProfile(clientParam);

    // Parse incoming Range header from the browser's <audio> element
    const rangeHeader = request.headers.get("range");
    let rangeStart = 0;
    let rangeEnd: number | undefined;

    if (rangeHeader) {
      const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
      if (match) {
        rangeStart = parseInt(match[1], 10);
        rangeEnd = match[2] ? parseInt(match[2], 10) : undefined;
      }
    }

    // Build outgoing request headers
    const outHeaders: Record<string, string> = {
      "User-Agent": userAgent,
      "Accept": "*/*",
      "Accept-Encoding": "identity",
    };

    if (isIOS) {
      // IOS: must send a bounded range — cap at IOS_MAX_CHUNK per request
      const effectiveEnd = rangeEnd !== undefined
        ? Math.min(rangeEnd, rangeStart + IOS_MAX_CHUNK - 1)
        : rangeStart + IOS_MAX_CHUNK - 1;
      const cappedEnd = totalSize ? Math.min(effectiveEnd, totalSize - 1) : effectiveEnd;
      outHeaders["Range"] = `bytes=${rangeStart}-${cappedEnd}`;
      rangeEnd = cappedEnd;
    } else {
      // ANDROID_VR and others support open-ended ranges
      if (rangeHeader) {
        outHeaders["Range"] = rangeHeader;
      }
      // No Range header → fetch full file (YouTube responds with 200)
    }

    const upstream = await fetch(url, {
      headers: outHeaders,
      redirect: "follow",
      // @ts-expect-error — Node 18+ fetch supports duplex for streaming
      duplex: "half",
    });

    if (!upstream.ok && upstream.status !== 206) {
      console.error(`[Stream] upstream ${upstream.status} for client=${clientParam} range=${outHeaders["Range"] ?? "none"}`);
      return new NextResponse(`Stream unavailable (${upstream.status})`, { status: upstream.status });
    }

    // Forward response headers to the browser
    const resHeaders = new Headers();

    const contentType = upstream.headers.get("content-type");
    if (contentType) resHeaders.set("Content-Type", contentType);

    const contentLength = upstream.headers.get("content-length");
    if (contentLength) resHeaders.set("Content-Length", contentLength);

    const contentRange = upstream.headers.get("content-range");
    if (contentRange) {
      resHeaders.set("Content-Range", contentRange);
    } else if (isIOS && totalSize !== undefined && rangeEnd !== undefined) {
      resHeaders.set("Content-Range", `bytes ${rangeStart}-${rangeEnd}/${totalSize}`);
    }

    resHeaders.set("Accept-Ranges", "bytes");
    resHeaders.set("Access-Control-Allow-Origin", "*");
    resHeaders.set("Cache-Control", "public, max-age=300");

    const status = upstream.status === 206 || (isIOS && rangeEnd !== undefined) ? 206 : 200;

    // Stream the body directly — do NOT buffer — avoids Vercel 4.5MB response limit
    return new NextResponse(upstream.body, { status, headers: resHeaders });
  } catch (error) {
    console.error("[Stream] Proxy error:", error);
    return new NextResponse("Stream proxy failed", { status: 502 });
  }
}

// ── Client profile resolution ─────────────────────────────────────────────────

function resolveClientProfile(clientParam: string): { userAgent: string; isIOS: boolean } {
  const c = clientParam.toUpperCase();

  // Must be checked before generic ANDROID to avoid wrong match
  if (c.includes("ANDROID_VR")) {
    return {
      userAgent: "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1; Cronet/112.0.5615.101)",
      isIOS: false,
    };
  }
  if (c.includes("ANDROID_MUSIC")) {
    return {
      userAgent: "com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 14; Pixel 8 Pro)",
      isIOS: false,
    };
  }
  if (c.includes("IOS")) {
    return {
      userAgent: "com.google.ios.youtube/20.49.4 (iPhone16,2; U; CPU iOS 18_2_1 like Mac OS X;)",
      isIOS: true,
    };
  }
  if (c.includes("ANDROID")) {
    // Covers both ANDROID and ANDROID_VR (already handled above) — generic Android UA
    return {
      userAgent: "com.google.android.youtube/20.49.37 (Linux; U; Android 14; en_US; Pixel 8 Pro)",
      isIOS: false,
    };
  }
  // TVHTML5_SIMPLY_EMBEDDED, WEB_REMIX, WEB, TVHTML5 — all use a browser UA
  return {
    userAgent: "Mozilla/5.0 (CrKey armv7l 1.5.44178) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    isIOS: false,
  };
}
