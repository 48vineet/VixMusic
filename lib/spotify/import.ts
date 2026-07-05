/**
 * Spotify Playlist Import
 * 
 * Allows importing a Spotify playlist by URL.
 * Uses the Spotify embed/oembed API (no auth) to get playlist info,
 * then searches YouTube Music for each track.
 */

const SPOTIFY_OEMBED_URL = "https://open.spotify.com/oembed";

export interface SpotifyTrack {
  name: string;
  artist: string;
  album: string;
}

export interface SpotifyPlaylistInfo {
  title: string;
  description: string;
  thumbnailUrl: string;
}

/**
 * Extract playlist ID from a Spotify URL.
 */
export function extractPlaylistId(url: string): string | null {
  const match = url.match(/playlist\/([a-zA-Z0-9]+)/);
  return match?.[1] ?? null;
}

/**
 * Get basic playlist info via Spotify oEmbed (no auth needed).
 */
export async function getPlaylistInfo(playlistUrl: string): Promise<SpotifyPlaylistInfo | null> {
  try {
    const response = await fetch(
      `${SPOTIFY_OEMBED_URL}?url=${encodeURIComponent(playlistUrl)}`,
    );
    if (!response.ok) return null;
    const data = await response.json();
    return {
      title: data.title ?? "Spotify Playlist",
      description: data.description ?? "",
      thumbnailUrl: data.thumbnail_url ?? "",
    };
  } catch {
    return null;
  }
}

/**
 * Parse Spotify playlist page HTML to extract tracks.
 * This works by fetching via a server-side API route to avoid CORS.
 * 
 * Note: For a more robust solution, the Spotify Web API with client credentials
 * could be used. This is a lightweight approach for Phase 3.
 */
export async function importSpotifyPlaylist(playlistUrl: string): Promise<{
  info: SpotifyPlaylistInfo | null;
  tracks: SpotifyTrack[];
}> {
  const response = await fetch("/api/spotify/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: playlistUrl }),
  });

  if (!response.ok) {
    return { info: null, tracks: [] };
  }

  return response.json();
}
