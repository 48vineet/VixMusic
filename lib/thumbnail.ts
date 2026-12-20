import type { Song } from "@/lib/models/types";

const GOOGLE_IMAGE_RE = /^https:\/\/(?:yt3|lh3)\.(?:googleusercontent|ggpht)\.com\//;

/**
 * Artwork for a song at roughly `size` pixels.
 * YouTube Music hands out 120px covers, but the image host resizes on request.
 */
export function songArtwork(song: Pick<Song, "videoId" | "thumbnailUrl">, size = 544): string {
  const url = song.thumbnailUrl;
  if (url && GOOGLE_IMAGE_RE.test(url)) {
    return url.replace(/=w\d+-h\d+/, `=w${size}-h${size}`);
  }
  if (size > 544) return `https://i.ytimg.com/vi/${song.videoId}/maxresdefault.jpg`;
  return url || `https://i.ytimg.com/vi/${song.videoId}/hqdefault.jpg`;
}

/** Always-available fallback for videos that have no maxres thumbnail. */
export function songArtworkFallback(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}
