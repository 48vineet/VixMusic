export interface YouTubeClient {
  name: string;
  clientName: string;
  clientVersion: string;
  clientId?: string;
  userAgent: string;
  platform?: string;
  /** Optional: override the base URL for this client */
  baseUrl?: string;
}

export const YOUTUBE_CLIENTS = {
  /**
   * ANDROID_MUSIC — Android YouTube Music app.
   */
  ANDROID_MUSIC: {
    name: "ANDROID_MUSIC",
    clientName: "ANDROID_MUSIC",
    clientVersion: "7.27.52",
    clientId: "21",
    userAgent: "com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 14; Pixel 8 Pro)",
    platform: "MOBILE",
    baseUrl: "https://music.youtube.com/youtubei/v1",
  },
  /** WEB_REMIX — YouTube Music web client. */
  WEB_REMIX: {
    name: "WEB_REMIX",
    clientName: "WEB_REMIX",
    clientVersion: "1.20250115.01.00",
    clientId: "67",
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    platform: "DESKTOP",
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
    baseUrl: "https://www.youtube.com/youtubei/v1",
  },
} satisfies Record<string, YouTubeClient>;

/** Fallback clients for search/browse */
export const FALLBACK_CLIENTS: YouTubeClient[] = [
  YOUTUBE_CLIENTS.WEB_REMIX,
  YOUTUBE_CLIENTS.WEB,
  YOUTUBE_CLIENTS.ANDROID_MUSIC,
];
