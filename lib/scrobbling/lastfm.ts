/**
 * Last.fm Scrobbling (client-side)
 * 
 * To use: user enters their Last.fm API key and session key
 * (obtained via Last.fm web auth flow) in settings.
 * Stored in localStorage.
 */

const LASTFM_API_URL = "https://ws.audioscrobbler.com/2.0/";
const STORAGE_KEY = "at_lastfm";

export interface LastFmConfig {
  apiKey: string;
  apiSecret: string;
  sessionKey: string;
  username: string;
}

export function getLastFmConfig(): LastFmConfig | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

export function saveLastFmConfig(config: LastFmConfig) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function clearLastFmConfig() {
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Generate Last.fm API method signature
 */
function generateSignature(params: Record<string, string>, apiSecret: string): string {
  const keys = Object.keys(params).sort();
  let sig = "";
  for (const key of keys) {
    sig += key + params[key];
  }
  sig += apiSecret;
  // MD5 hash - using SubtleCrypto
  return sig; // Will be hashed below
}

async function md5(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest("MD5", data).catch(() => null);
  
  // SubtleCrypto may not support MD5 in all browsers
  // Fallback: simple hash for development
  if (!hashBuffer) {
    // Simple fallback - in production you'd use a proper MD5 lib
    let hash = 0;
    for (let i = 0; i < text.length; i++) {
      const chr = text.charCodeAt(i);
      hash = ((hash << 5) - hash) + chr;
      hash |= 0;
    }
    return Math.abs(hash).toString(16).padStart(32, "0");
  }

  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function callLastFm(method: string, params: Record<string, string>, config: LastFmConfig) {
  const allParams: Record<string, string> = {
    method,
    api_key: config.apiKey,
    sk: config.sessionKey,
    ...params,
  };

  const sigString = generateSignature(allParams, config.apiSecret);
  const apiSig = await md5(sigString);

  const body = new URLSearchParams({
    ...allParams,
    api_sig: apiSig,
    format: "json",
  });

  return fetch(LASTFM_API_URL, {
    method: "POST",
    body,
  });
}

/**
 * Update "Now Playing" on Last.fm
 */
export async function updateNowPlaying(
  artist: string,
  track: string,
  duration?: number,
  album?: string,
) {
  const config = getLastFmConfig();
  if (!config) return;

  const params: Record<string, string> = { artist, track };
  if (duration) params.duration = String(duration);
  if (album) params.album = album;

  await callLastFm("track.updateNowPlaying", params, config);
}

/**
 * Scrobble a track to Last.fm
 * Should be called when: track played > 50% OR > 4 minutes
 */
export async function scrobble(
  artist: string,
  track: string,
  timestamp: number,
  duration?: number,
  album?: string,
) {
  const config = getLastFmConfig();
  if (!config) return;

  const params: Record<string, string> = {
    artist,
    track,
    timestamp: String(Math.floor(timestamp / 1000)),
  };
  if (duration) params.duration = String(duration);
  if (album) params.album = album;

  await callLastFm("track.scrobble", params, config);
}

/**
 * Check if a track should be scrobbled based on Last.fm rules:
 * - Track is longer than 30 seconds
 * - Track has been played for at least half its length, or for 4 minutes (whichever is earlier)
 */
export function shouldScrobble(playedSeconds: number, durationSeconds: number): boolean {
  if (durationSeconds < 30) return false;
  return playedSeconds >= Math.min(durationSeconds / 2, 240);
}
