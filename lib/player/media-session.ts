"use client";

import type { Song } from "@/lib/models/types";

type MediaSessionHandlers = {
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onPrevious: () => void;
};

export function updateMediaSession(track: Song | null, handlers: MediaSessionHandlers) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
    return;
  }

  navigator.mediaSession.metadata = track
    ? new MediaMetadata({
        title: track.title,
        artist: track.artists.map((artist) => artist.name).join(", "),
        album: track.album?.title,
        artwork: track.thumbnailUrl
          ? [
              {
                src: track.thumbnailUrl,
                sizes: "512x512",
                type: "image/jpeg",
              },
            ]
          : [],
      })
    : null;

  navigator.mediaSession.setActionHandler("play", handlers.onPlay);
  navigator.mediaSession.setActionHandler("pause", handlers.onPause);
  navigator.mediaSession.setActionHandler("nexttrack", handlers.onNext);
  navigator.mediaSession.setActionHandler("previoustrack", handlers.onPrevious);
}
