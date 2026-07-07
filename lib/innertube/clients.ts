export interface YouTubeClient {
  name: string;
  clientName: string;
  clientVersion: string;
  clientId?: string;
  userAgent: string;
  platform?: string;
  useSignatureTimestamp?: boolean;
  useWebPoTokens?: boolean;
  /** If true, this client is used for getting stream URLs (player endpoint) */
  canGetStreams?: boolean;
  /** Optional: override the base URL for this client */
  baseUrl?: string;
}

export const YOUTUBE_CLIENTS = {
  /**
   * TVHTML5_SIMPLY_EMBEDDED_PLAYER — The TV embed player.
   * This is currently the most reliable client for getting stream URLs
   * WITHOUT needing a poToken. Used by yt-dlp and Invidious.
   */
  TVHTML5_SIMPLY_EMBEDDED: {
    name: "TVHTML5_SIMPLY_EMBEDDED",
    clientName: "TVHTML5_SIMPLY_EMBEDDED_PLAYER",
    clientVersion: "2.0",
    clientId: "85",
    userAgent: "Mozilla/5.0 (CrKey armv7l 1.5.44178) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    platform: "TV",
    canGetStreams: true,
    baseUrl: "https://www.youtube.com/youtubei/v1",
  },
  /**
   * IOS — iOS YouTube app client.
   * Often returns HLS streams. Doesn't need poToken.
   */
  IOS: {
    name: "IOS",
    clientName: "IOS",
    clientVersion: "20.49.4",
    clientId: "5",
    userAgent: "com.google.ios.youtube/20.49.4 (iPhone16,2; U; CPU iOS 18_2_1 like Mac OS X;)",
    platform: "MOBILE",
    canGetStreams: true,
    baseUrl: "https://www.youtube.com/youtubei/v1",
  },
  /**
   * ANDROID_MUSIC — Android YouTube Music app.
   * Used for search/browse. Can sometimes get streams too.
   */
  ANDROID_MUSIC: {
    name: "ANDROID_MUSIC",
    clientName: "ANDROID_MUSIC",
    clientVersion: "7.27.52",
    clientId: "21",
    userAgent: "com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 14; Pixel 8 Pro)",
    platform: "MOBILE",
    canGetStreams: true,
    baseUrl: "https://music.youtube.com/youtubei/v1",
  },
  /** WEB_REMIX — YouTube Music web client. Needs poToken for streams. */
  WEB_REMIX: {
    name: "WEB_REMIX",
    clientName: "WEB_REMIX",
    clientVersion: "1.20250115.01.00",
    clientId: "67",
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    platform: "DESKTOP",
    useSignatureTimestamp: true,
    useWebPoTokens: true,
    baseUrl: "https://music.youtube.com/youtubei/v1",
  },
  /** WEB — Regular YouTube web client. */
  WEB: {
    name: "WEB",
    clientName: "WEB",
    clientVersion: "2.20250115.01.00",
    clientId: "1",
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    platform: "DESKTOP",
    useSignatureTimestamp: true,
    baseUrl: "https://www.youtube.com/youtubei/v1",
  },
  /** TVHTML5 — Regular TV client. */
  TVHTML5: {
    name: "TVHTML5",
    clientName: "TVHTML5",
    clientVersion: "7.20250115.10.00",
    clientId: "7",
    userAgent: "Mozilla/5.0 (SMART-TV; Linux; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    platform: "TV",
    canGetStreams: true,
    baseUrl: "https://www.youtube.com/youtubei/v1",
  },
  /** ANDROID — Regular YouTube app on Android. */
  ANDROID: {
    name: "ANDROID",
    clientName: "ANDROID",
    clientVersion: "20.49.37",
    clientId: "3",
    userAgent: "com.google.android.youtube/20.49.37 (Linux; U; Android 14; en_US; Pixel 8 Pro)",
    platform: "MOBILE",
    canGetStreams: true,
    baseUrl: "https://www.youtube.com/youtubei/v1",
  },
} satisfies Record<string, YouTubeClient>;

/** Default client for search/browse (music-focused) */
export const DEFAULT_CLIENT = YOUTUBE_CLIENTS.WEB_REMIX;

/**
 * Fallback clients for the PLAYER endpoint (getting stream URLs).
 * Ordered by reliability for ad-free streams from datacenter IPs:
 * 1. TVHTML5_SIMPLY_EMBEDDED — most reliable, returns webm/opus, no poToken needed
 * 2. ANDROID — regular Android client, returns direct stream URLs from any IP
 * 3. ANDROID_MUSIC — YT Music specific, may work without poToken
 * 4. TVHTML5 — regular TV client
 *
 * NOTE: IOS client returns 403 on stream fetch (URL is IP+session locked).
 * NOTE: WEB_REMIX needs poToken for streams.
 */
export const PLAYER_FALLBACK_CLIENTS: YouTubeClient[] = [
  YOUTUBE_CLIENTS.TVHTML5_SIMPLY_EMBEDDED,
  YOUTUBE_CLIENTS.ANDROID,
  YOUTUBE_CLIENTS.ANDROID_MUSIC,
  YOUTUBE_CLIENTS.TVHTML5,
];

/** Fallback clients for search/browse */
export const FALLBACK_CLIENTS: YouTubeClient[] = [
  YOUTUBE_CLIENTS.WEB_REMIX,
  YOUTUBE_CLIENTS.WEB,
  YOUTUBE_CLIENTS.ANDROID_MUSIC,
];
