"use client";

import { useEffect, useRef } from "react";

// ── YouTube IFrame Player API Type Definitions ──────────────────────────────

export const YTPlayerState = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const;

export interface YTPlayerInstance {
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  loadVideoById(videoId: string, startSeconds?: number): void;
  cueVideoById(videoId: string, startSeconds?: number): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  setVolume(volume: number): void;
  getVolume(): number;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getVideoData(): { video_id?: string; title?: string; author?: string };
  destroy(): void;
}

interface YTPlayerOptions {
  height?: string | number;
  width?: string | number;
  videoId?: string;
  playerVars?: Record<string, string | number | undefined>;
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void;
    onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
    onError?: (event: { data: number; target: YTPlayerInstance }) => void;
  };
}

interface YTNamespace {
  Player: new (
    elementId: string | HTMLElement,
    options: YTPlayerOptions,
  ) => YTPlayerInstance;
  PlayerState: typeof YTPlayerState;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

// ── IFrame API Script Loader ────────────────────────────────────────────────

let iframeApiPromise: Promise<YTNamespace> | null = null;

export function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("YouTube IFrame API requires browser"));
  }

  if (window.YT && typeof window.YT.Player === "function") {
    return Promise.resolve(window.YT);
  }

  if (iframeApiPromise) {
    return iframeApiPromise;
  }

  iframeApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const previousCallback = window.onYouTubeIframeAPIReady;

    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousCallback === "function") {
        previousCallback();
      }
      if (window.YT && typeof window.YT.Player === "function") {
        resolve(window.YT);
      } else {
        iframeApiPromise = null;
        reject(new Error("window.YT.Player unavailable after API ready"));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );

    if (!existingScript) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      tag.onerror = () => {
        iframeApiPromise = null;
        reject(new Error("Failed to load YouTube IFrame Player API"));
      };
      const firstScriptTag = document.getElementsByTagName("script")[0];
      if (firstScriptTag?.parentNode) {
        firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
      } else {
        document.head.appendChild(tag);
      }
    }
  });

  return iframeApiPromise;
}

// ── Hidden Official IFrame Player Component ─────────────────────────────────

export interface YouTubeIframePlayerProps {
  videoId: string | null;
  volume: number; // 0..1
  isMuted: boolean;
  onPlayerReady: (player: YTPlayerInstance) => void;
  onPlayerDestroyed?: () => void;
  onStateChange: (state: number, player: YTPlayerInstance) => void;
  onFatalError: (message: string) => void;
}

function describeYtError(code: number): string {
  switch (code) {
    case 2:
      return "Invalid video ID";
    case 5:
      return "HTML5 player error";
    case 100:
      return "Video not found or private";
    case 101:
    case 150:
      return "Playback restricted by video owner";
    default:
      return `YouTube player error (${code})`;
  }
}

export function YouTubeIframePlayer({
  videoId,
  volume,
  isMuted,
  onPlayerReady,
  onPlayerDestroyed,
  onStateChange,
  onFatalError,
}: YouTubeIframePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const retryCountRef = useRef(0);
  const mountedVideoIdRef = useRef<string | null>(null);

  const callbacksRef = useRef({
    onPlayerReady,
    onPlayerDestroyed,
    onStateChange,
    onFatalError,
    volume,
    isMuted,
  });

  useEffect(() => {
    callbacksRef.current = {
      onPlayerReady,
      onPlayerDestroyed,
      onStateChange,
      onFatalError,
      volume,
      isMuted,
    };
  });

  useEffect(() => {
    if (!videoId) {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
        mountedVideoIdRef.current = null;
        callbacksRef.current.onPlayerDestroyed?.();
      }
      return;
    }

    let cancelled = false;
    retryCountRef.current = 0;

    const destroyInstance = () => {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
        callbacksRef.current.onPlayerDestroyed?.();
      }
      if (containerRef.current) {
        containerRef.current.innerHTML = "";
      }
    };

    const createInstance = async (targetVideoId: string) => {
      try {
        const YT = await loadYouTubeIframeApi();
        if (cancelled || !containerRef.current) return;

        destroyInstance();

        const targetEl = document.createElement("div");
        containerRef.current.appendChild(targetEl);

        const instance = new YT.Player(targetEl, {
          width: 1,
          height: 1,
          videoId: targetVideoId,
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            origin:
              typeof window !== "undefined" ? window.location.origin : undefined,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              const p = event.target;
              playerRef.current = p;
              mountedVideoIdRef.current = targetVideoId;

              const { volume: vol, isMuted: muted } = callbacksRef.current;
              p.setVolume(Math.round(Math.max(0, Math.min(1, vol)) * 100));
              if (muted) {
                p.mute();
              } else {
                p.unMute();
              }

              callbacksRef.current.onPlayerReady(p);
            },
            onStateChange: (event) => {
              if (cancelled) return;
              callbacksRef.current.onStateChange(event.data, event.target);
            },
            onError: (event) => {
              if (cancelled) return;
              const code = event.data;
              if (retryCountRef.current < 1) {
                retryCountRef.current += 1;
                void createInstance(targetVideoId);
              } else {
                callbacksRef.current.onFatalError(describeYtError(code));
              }
            },
          },
        });

        playerRef.current = instance;
      } catch (err) {
        if (cancelled) return;
        if (retryCountRef.current < 1) {
          retryCountRef.current += 1;
          void createInstance(targetVideoId);
        } else {
          callbacksRef.current.onFatalError(
            err instanceof Error
              ? err.message
              : "Failed to initialize YouTube player",
          );
        }
      }
    };

    void createInstance(videoId);

    return () => {
      cancelled = true;
      destroyInstance();
      mountedVideoIdRef.current = null;
    };
  }, [videoId]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{
        position: "absolute",
        width: "1px",
        height: "1px",
        overflow: "hidden",
        opacity: 0,
        pointerEvents: "none",
      }}
    />
  );
}
