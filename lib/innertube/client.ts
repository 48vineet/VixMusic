import { FALLBACK_CLIENTS, PLAYER_FALLBACK_CLIENTS, type YouTubeClient } from "@/lib/innertube/clients";
import {
  DEFAULT_API_KEY,
  DEFAULT_HEADERS,
  DEFAULT_PO_TOKEN,
  DEFAULT_SIGNATURE_TIMESTAMP,
  DEFAULT_VISITOR_DATA,
  INNERTUBE_ENDPOINTS,
  YOUTUBEI_BASE_URL,
} from "@/lib/innertube/constants";
import { PoTokenMinter } from "@/lib/potoken";
import { getAccessToken } from "@/lib/auth/session";
import type {
  BrowseResponse,
  NextResponse,
  PlayerResponse,
  SearchResponse,
} from "@/lib/innertube/types";

interface RequestOptions {
  body?: Record<string, unknown>;
  client?: YouTubeClient;
}

export interface PlaybackAuthState {
  visitorData?: string;
  poToken?: string;
  signatureTimestamp?: number;
}

export class InnerTube {
  constructor(
    private readonly authState: PlaybackAuthState = {
      visitorData: DEFAULT_VISITOR_DATA,
      poToken: DEFAULT_PO_TOKEN,
      signatureTimestamp: DEFAULT_SIGNATURE_TIMESTAMP,
    },
  ) {}

  private buildBody(client: YouTubeClient, body: Record<string, unknown> = {}) {
    const clientContext: Record<string, unknown> = {
      clientName: client.clientName,
      clientVersion: client.clientVersion,
      platform: client.platform,
      visitorData: this.authState.visitorData,
    };

    // For embed clients, add thirdParty context
    if (client.clientName === "TVHTML5_SIMPLY_EMBEDDED_PLAYER") {
      return {
        context: {
          client: clientContext,
          thirdParty: {
            embedUrl: "https://www.youtube.com/",
          },
        },
        ...body,
      };
    }

    // For mobile clients, add OS info
    if (client.platform === "MOBILE") {
      if (client.clientName === "IOS") {
        clientContext.deviceModel = "iPhone16,2";
        clientContext.osName = "iOS";
        clientContext.osVersion = "18.2.1";
      } else if (client.clientName === "ANDROID" || client.clientName === "ANDROID_MUSIC") {
        clientContext.androidSdkVersion = 34;
        clientContext.osName = "Android";
        clientContext.osVersion = "14";
      }
    }

    return {
      context: {
        client: clientContext,
      },
      serviceIntegrityDimensions: (client.useWebPoTokens && this.authState.poToken)
        ? { poToken: this.authState.poToken }
        : undefined,
      playbackContext: (client.useSignatureTimestamp && this.authState.signatureTimestamp)
        ? { contentPlaybackContext: { signatureTimestamp: this.authState.signatureTimestamp } }
        : undefined,
      ...body,
    };
  }

  private async request<T>(endpoint: string, { body = {}, client }: RequestOptions = {}) {
    const candidates = client ? [client] : FALLBACK_CLIENTS;
    let lastError: Error | null = null;

    // Attach the YouTube OAuth token if the user is logged in
    const accessToken = await getAccessToken().catch(() => null);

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
          "x-goog-visitor-id": this.authState.visitorData ?? DEFAULT_VISITOR_DATA,
        };
        if (accessToken) {
          headers["Authorization"] = `Bearer ${accessToken}`;
        }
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

  /**
   * Get player response (stream URL).
   * Tries multiple clients with smart fallback — the first client that returns
   * a valid stream URL wins.
   */
  async player(videoId: string, client?: YouTubeClient): Promise<PlayerResponse> {
    const candidates = client ? [client] : PLAYER_FALLBACK_CLIENTS;
    let lastError: Error | null = null;
    let lastResponse: PlayerResponse | null = null;

    for (const candidate of candidates) {
      try {
        const baseUrl = candidate.baseUrl ?? YOUTUBEI_BASE_URL;
        const originUrl = baseUrl.includes("music.youtube.com")
          ? "https://music.youtube.com"
          : "https://www.youtube.com";
        const response = await fetch(`${baseUrl}${INNERTUBE_ENDPOINTS.player}?key=${DEFAULT_API_KEY}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "origin": originUrl,
            "referer": `${originUrl}/`,
            "accept": "*/*",
            "user-agent": candidate.userAgent,
            "x-youtube-client-name": candidate.clientId ?? candidate.clientName,
            "x-youtube-client-version": candidate.clientVersion,
            "x-goog-visitor-id": this.authState.visitorData ?? DEFAULT_VISITOR_DATA,
          },
          body: JSON.stringify(this.buildBody(candidate, {
            videoId,
            contentCheckOk: true,
            racyCheckOk: true,
          })),
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`Player request failed with ${response.status} using ${candidate.name}`);
        }

        const playerResponse = (await response.json()) as PlayerResponse;
        lastResponse = playerResponse;

        // Check if we actually got stream URLs
        const hasStreams =
          (playerResponse.streamingData?.adaptiveFormats?.length ?? 0) > 0 ||
          (playerResponse.streamingData?.formats?.length ?? 0) > 0;

        if (hasStreams) {
          // Check if any format has a URL (not just cipher)
          const allFormats = [
            ...(playerResponse.streamingData?.adaptiveFormats ?? []),
            ...(playerResponse.streamingData?.formats ?? []),
          ];
          const hasUrl = allFormats.some((f) => f.url);
          if (hasUrl) {
            return playerResponse;
          }
        }

        // If no streams, continue to next client
      } catch (error) {
        lastError = error instanceof Error ? error : new Error("Unknown error");
      }
    }

    // Return last response even if it lacks streams (caller can handle)
    if (lastResponse) return lastResponse;
    throw lastError ?? new Error("All player clients failed");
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

  next(videoId: string, playlistId?: string) {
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

// ── visitorData cache (shared with player route's getVisitorData) ─────────────

let _cachedVisitorData: string | null = null;
let _visitorDataExpiresAt = 0;
const VISITOR_DATA_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

async function getFreshVisitorData(): Promise<string> {
  if (_cachedVisitorData && Date.now() < _visitorDataExpiresAt) {
    return _cachedVisitorData;
  }

  // Prefer visitorData from the PoTokenMinter — it already manages a fresh one
  const minter = PoTokenMinter.getInstance();
  const session = await minter.getSessionToken();
  if (session?.visitorData) {
    _cachedVisitorData = session.visitorData;
    _visitorDataExpiresAt = Date.now() + VISITOR_DATA_TTL_MS;
    return _cachedVisitorData;
  }

  // Fallback: obtain visitorData via a minimal browse request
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
    _cachedVisitorData = vd;
    _visitorDataExpiresAt = Date.now() + VISITOR_DATA_TTL_MS;
    return vd;
  }

  // Last resort: use the compile-time default (better than nothing)
  return DEFAULT_VISITOR_DATA;
}

export async function createInnerTube(): Promise<InnerTube> {
  const visitorData = await getFreshVisitorData();
  return new InnerTube({ visitorData });
}
