import { FALLBACK_CLIENTS, type YouTubeClient } from "@/lib/innertube/clients";
import {
  DEFAULT_API_KEY,
  DEFAULT_VISITOR_DATA,
  INNERTUBE_ENDPOINTS,
  YOUTUBEI_BASE_URL,
} from "@/lib/innertube/constants";
import type {
  BrowseResponse,
  NextResponse,
  SearchResponse,
} from "@/lib/innertube/types";

interface RequestOptions {
  body?: Record<string, unknown>;
  client?: YouTubeClient;
}

export class InnerTube {
  constructor(
    private readonly visitorData: string = DEFAULT_VISITOR_DATA,
  ) {}

  private buildBody(client: YouTubeClient, body: Record<string, unknown> = {}) {
    const clientContext: Record<string, unknown> = {
      clientName: client.clientName,
      clientVersion: client.clientVersion,
      platform: client.platform,
      visitorData: this.visitorData,
    };

    // For mobile clients, add OS info
    if (client.platform === "MOBILE") {
      clientContext.androidSdkVersion = 34;
      clientContext.osName = "Android";
      clientContext.osVersion = "14";
    }

    return {
      context: {
        client: clientContext,
      },
      ...body,
    };
  }

  private async request<T>(endpoint: string, { body = {}, client }: RequestOptions = {}) {
    const candidates = client ? [client] : FALLBACK_CLIENTS;
    let lastError: Error | null = null;

    for (const candidate of candidates) {
      try {
        const baseUrl = candidate.baseUrl ?? YOUTUBEI_BASE_URL;
        const originUrl = baseUrl.includes("music.youtube.com")
          ? "https://music.youtube.com"
          : "https://www.youtube.com";
        const headers: Record<string, string> = {
          "content-type": "application/json",
          "origin": originUrl,
          "referer": `${originUrl}/`,
          "accept": "*/*",
          "user-agent": candidate.userAgent,
          "x-youtube-client-name": candidate.clientId ?? candidate.clientName,
          "x-youtube-client-version": candidate.clientVersion,
          "x-goog-visitor-id": this.visitorData,
        };
        const response = await fetch(`${baseUrl}${endpoint}?key=${DEFAULT_API_KEY}`, {
          method: "POST",
          headers,
          body: JSON.stringify(this.buildBody(candidate, body)),
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`Innertube ${endpoint} failed with ${response.status}`);
        }

        return (await response.json()) as T;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error("Unknown Innertube error");
      }
    }

    throw lastError ?? new Error(`Innertube ${endpoint} request failed`);
  }

  search(query: string) {
    // params filters results to songs only — same value YouTube Music sends for the Songs tab
    return this.request<SearchResponse>(INNERTUBE_ENDPOINTS.search, {
      body: { query, params: "Eg-KAQwIARAAGAAgASgAMABqChAEEAMQCRAFEAo%3D" },
    });
  }

  browse(browseId?: string, params?: string) {
    return this.request<BrowseResponse>(INNERTUBE_ENDPOINTS.browse, {
      body: {
        browseId: browseId ?? "FEmusic_home",
        params,
      },
    });
  }

  /** Up-next queue. Defaults to the song's radio, which is a list of similar songs. */
  next(videoId: string, playlistId = `RDAMVM${videoId}`) {
    return this.request<NextResponse>(INNERTUBE_ENDPOINTS.next, {
      body: {
        videoId,
        playlistId,
        enablePersistentPlaylistPanel: true,
        isAudioOnly: true,
      },
    });
  }
}

// ── visitorData cache ────────────────────────────────────────────────────────

let _cachedVisitorData: string | null = null;
let _visitorDataExpiresAt = 0;
const VISITOR_DATA_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

async function getFreshVisitorData(): Promise<string> {
  if (_cachedVisitorData && Date.now() < _visitorDataExpiresAt) {
    return _cachedVisitorData;
  }

  // Fetch visitorData from YouTube's browse endpoint directly.
  try {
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
        signal: AbortSignal.timeout(8_000),
      },
    );
    const data = await response.json();
    const vd = data?.responseContext?.visitorData as string | undefined;
    if (vd) {
      _cachedVisitorData = vd;
      _visitorDataExpiresAt = Date.now() + VISITOR_DATA_TTL_MS;
      return vd;
    }
  } catch {
    // Network error — fall through to the compile-time default below
  }

  // Last resort: use the compile-time default (better than nothing)
  return DEFAULT_VISITOR_DATA;
}

export async function createInnerTube(): Promise<InnerTube> {
  const visitorData = await getFreshVisitorData();
  return new InnerTube(visitorData);
}
