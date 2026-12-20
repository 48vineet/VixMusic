"use client";

import type { Song } from "@/lib/models/types";
import { usePlayerStore } from "@/lib/player/store";

const MAX_CACHED = 50;
const cache = new Map<string, Promise<Song[]>>();

/**
 * Songs YouTube Music would play after `videoId`, usually starting with the
 * song itself (with full metadata). Cached per session; failures are not.
 */
export function getUpNext(videoId: string): Promise<Song[]> {
  const cached = cache.get(videoId);
  if (cached) return cached;

  const request = fetch(`/api/innertube/next?videoId=${encodeURIComponent(videoId)}`, {
    signal: AbortSignal.timeout(20_000),
  })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Up next failed with ${response.status}`);
      const { songs } = (await response.json()) as { songs: Song[] };
      if (!songs.length) throw new Error("Up next returned no songs");
      return songs;
    })
    .catch((error) => {
      cache.delete(videoId);
      console.warn("[VixMusic] Up next unavailable:", error);
      return [];
    });

  if (cache.size >= MAX_CACHED) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(videoId, request);
  return request;
}

/** Play a song and fill the queue with similar ones. */
export async function playWithRadio(song: Song) {
  usePlayerStore.getState().playTrack(song, [song]);
  const similar = await getUpNext(song.videoId);
  usePlayerStore.getState().appendRadio(song, similar);
}
