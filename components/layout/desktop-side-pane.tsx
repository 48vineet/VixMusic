"use client";

import { ListMusic, Music2, X } from "lucide-react";
import { LyricsPanel } from "@/components/player/lyrics-panel";
import { ArtworkAmbience } from "@/components/player/player-bar";
import { Thumbnail } from "@/components/ui/thumbnail";
import { useAudioPlayer } from "@/lib/player/audio";
import { usePlayerStore } from "@/lib/player/store";
import { useDesktopPane } from "./desktop-pane-context";

export function DesktopSidePane() {
  const { pane, togglePane, closePane } = useDesktopPane();
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const queue = usePlayerStore((state) => state.queue);
  const currentIndex = usePlayerStore((state) => state.currentIndex);
  const playTrack = usePlayerStore((state) => state.playTrack);
  const { currentTime, duration, seek } = useAudioPlayer();

  if (!pane) return null;

  return (
    <aside className="relative hidden h-[calc(100%-76px)] w-[328px] shrink-0 flex-col self-start overflow-hidden rounded-xl border border-white/[0.07] bg-[#101012] xl:flex">
      {currentTrack && <ArtworkAmbience videoId={currentTrack.videoId} />}
      <div className="relative z-10 flex h-14 shrink-0 items-center gap-1 border-b border-white/[0.07] bg-[#101012]/30 px-3 backdrop-blur-xl">
        <button
          type="button"
          onClick={() => togglePane("lyrics")}
          aria-pressed={pane === "lyrics"}
          className={`flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors ${pane === "lyrics" ? "bg-white/[0.09] text-white" : "text-white/45 hover:text-white/75"}`}
        >
          <Music2 size={16} /> Lyrics
        </button>
        <button
          type="button"
          onClick={() => togglePane("queue")}
          aria-pressed={pane === "queue"}
          className={`flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors ${pane === "queue" ? "bg-white/[0.09] text-white" : "text-white/45 hover:text-white/75"}`}
        >
          <ListMusic size={16} /> Queue
        </button>
        <button type="button" onClick={closePane} aria-label="Close side panel" className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white/80">
          <X size={17} />
        </button>
      </div>

      {pane === "lyrics" ? (
        currentTrack ? (
          <div className="relative z-10 min-h-0 flex-1 overflow-hidden px-4 py-3">
            <LyricsPanel currentTime={currentTime} audioDuration={duration} seek={seek} />
          </div>
        ) : (
          <div className="relative z-10 flex flex-1 items-center justify-center px-8 text-center text-sm text-white/40">Play a track to see its lyrics here.</div>
        )
      ) : (
        <div className="relative z-10 min-h-0 flex-1 overflow-y-auto p-3">
          <p className="mb-3 px-2 text-xs font-semibold uppercase tracking-[0.14em] text-white/35">Up next</p>
          {queue.length ? (
            <div className="space-y-1">
              {queue.map((song, index) => {
                const active = index === currentIndex;
                return (
                  <button
                    key={song.videoId}
                    type="button"
                    onClick={() => playTrack(song, queue)}
                    className={`flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors ${active ? "bg-white/[0.08]" : "hover:bg-white/[0.04]"}`}
                  >
                    <Thumbnail src={song.thumbnailUrl || `https://i.ytimg.com/vi/${song.videoId}/mqdefault.jpg`} alt="" className="h-10 w-10 shrink-0 rounded-[8px] object-cover" />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[13px] font-medium ${active ? "text-white" : "text-white/75"}`}>{song.title}</span>
                      <span className="block truncate text-xs text-white/40">{song.artists.map((artist) => artist.name).join(", ")}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="px-2 py-5 text-sm text-white/40">Your queue is empty.</p>
          )}
        </div>
      )}
    </aside>
  );
}
