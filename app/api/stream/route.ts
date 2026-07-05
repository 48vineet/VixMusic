import { NextResponse } from "next/server";

/**
 * Proxies YouTube audio streams to bypass CORS restrictions.
 *
 * YouTube rate-limits per-IP requests to stream URLs. To minimize requests:
 * - For the initial load (no range or range=bytes=0-), fetch the full content in one request
 *   using a small bounded range that YouTube accepts, then stream it to the browser
 * - For IOS: must use bounded Range (open-ended returns 403)
 * - For ANDROID_VR: supports open Range and no-Range (full file in one shot)
 *
 * Key insight: YouTube counts each fetch() as a separate request against rate limits.
 * We minimize total requests by fetching the largest chunk possible per call.
 */

const IOS_MAX_CHUNK = 1048576; // 1MB — max YouTube allows for IOS per request

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const url = searchParams.get("url");

  if (!url) {
    return NextResponse.json({ error: "url is required" }, { status: 400 });
  }

  try {
    const streamUrl = new URL(url);
    const clientParam = streamUrl.searchParams.get("c") ?? "";
    const clen = streamUrl.searchParams.get("clen");
    const totalSize = clen ? parseInt(clen, 10) : undefined;

    const { userAgent, origin, referer, isIOS } = resolveClientProfile(clientParam);

    // Parse incoming Range header from browser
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

    // Build outgoing headers
    const outHeaders: Record<string, string> = {
      "User-Agent": userAgent,
      "Accept": "*/*",
      "Accept-Encoding": "identity",
    };
    if (origin) outHeaders["Origin"] = origin;
    if (referer) outHeaders["Referer"] = referer;

    if (isIOS) {
      // IOS: Must send bounded range. Cap at IOS_MAX_CHUNK.
      const effectiveEnd = rangeEnd !== undefined
        ? Math.min(rangeEnd, rangeStart + IOS_MAX_CHUNK - 1)
        : rangeStart + IOS_MAX_CHUNK - 1;
      const cappedEnd = totalSize ? Math.min(effectiveEnd, totalSize - 1) : effectiveEnd;
      outHeaders["Range"] = `bytes=${rangeStart}-${cappedEnd}`;
      rangeEnd = cappedEnd;
    } else {
      // ANDROID_VR / others: pass range through (supports open ranges)
      if (rangeHeader) {
        outHeaders["Range"] = rangeHeader;
      }
      // No range = full file download (200 OK)
    }

    const response = await fetch(url, { headers: outHeaders, redirect: "follow" });

    if (!response.ok && response.status !== 206) {
      console.error(`[Stream] ${response.status} for c=${clientParam} range=${outHeaders["Range"] ?? "none"}`);
      return new NextResponse(`Stream unavailable (${response.status})`, { status: response.status });
    }

    // Build response headers for the browser
    const resHeaders = new Headers();

    const contentType = response.headers.get("content-type");
    if (contentType) resHeaders.set("Content-Type", contentType);

    const contentLength = response.headers.get("content-length");
    if (contentLength) resHeaders.set("Content-Length", contentLength);

    const contentRange = response.headers.get("content-range");
    if (contentRange) {
      resHeaders.set("Content-Range", contentRange);
    } else if (isIOS && totalSize && rangeEnd !== undefined) {
      // Construct Content-Range for IOS bounded responses
      resHeaders.set("Content-Range", `bytes ${rangeStart}-${rangeEnd}/${totalSize}`);
    }

    resHeaders.set("Accept-Ranges", "bytes");
    resHeaders.set("Access-Control-Allow-Origin", "*");
    resHeaders.set("Cache-Control", "public, max-age=300");

    const status = response.status === 206 || (isIOS && rangeEnd !== undefined) ? 206 : 200;

    return new NextResponse(response.body, { status, headers: resHeaders });
  } catch (error) {
    console.error("[Stream] Proxy error:", error);
    return new NextResponse("Stream proxy failed", { status: 502 });
  }
}

function resolveClientProfile(clientParam: string) {
  if (clientParam.includes("ANDROID_VR") || clientParam === "28") {
    return {
      userAgent: "com.google.android.apps.youtube.vr.oculus/1.37 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1; Cronet/107.0.5284.2)",
      origin: undefined,
      referer: undefined,
      isIOS: false,
    };
  }
  if (clientParam.includes("IOS")) {
    return {
      userAgent: "com.google.ios.youtube/20.03.02 (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X;)",
      origin: undefined,
      referer: undefined,
      isIOS: true,
    };
  }
  if (clientParam.includes("ANDROID")) {
    return {
      userAgent: "com.google.android.youtube/20.49.37 (Linux; U; Android 14; en_US; Pixel 8 Pro)",
      origin: undefined,
      referer: undefined,
      isIOS: false,
    };
  }
  if (clientParam.includes("WEB_REMIX")) {
    return {
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      origin: "https://music.youtube.com",
      referer: "https://music.youtube.com/",
      isIOS: false,
    };
  }
  if (clientParam.includes("WEB")) {
    return {
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      origin: "https://www.youtube.com",
      referer: "https://www.youtube.com/",
      isIOS: false,
    };
  }
  return {
    userAgent: "Mozilla/5.0 (CrKey armv7l 1.5.44178) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    origin: "https://www.youtube.com",
    referer: "https://www.youtube.com/",
    isIOS: false,
  };
}
