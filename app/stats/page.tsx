"use client";

import { useState, useMemo } from "react";
import type { Song } from "@/lib/models/types";

interface ListeningStats {
  totalPlays: number;
  totalMinutes: number;
  topSongs: Array<Song & { playCount: number }>;
  topArtists: Array<{ name: string; plays: number }>;
  streakDays: number;
}

function getHistory(): Song[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem("at_history") ?? "[]");
  } catch {
    return [];
  }
}

function computeStats(history: Song[]): ListeningStats {
  const songCounts = new Map<string, { song: Song; count: number }>();
  const artistCounts = new Map<string, number>();

  for (const song of history) {
    const existing = songCounts.get(song.videoId);
    if (existing) {
      existing.count++;
    } else {
      songCounts.set(song.videoId, { song, count: 1 });
    }

    for (const artist of song.artists) {
      artistCounts.set(artist.name, (artistCounts.get(artist.name) ?? 0) + 1);
    }
  }

  const topSongs = Array.from(songCounts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map(({ song, count }) => ({ ...song, playCount: count }));

  const topArtists = Array.from(artistCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, plays]) => ({ name, plays }));

  const totalMinutes = history.reduce((acc, song) => {
    const raw = song.duration;
    let seconds = 210;
    if (raw) {
      if (raw.includes(":")) {
        const parts = raw.split(":").map(Number);
        if (parts.length === 3) {
          seconds = (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
        } else {
          seconds = (parts[0] || 0) * 60 + (parts[1] || 0);
        }
      } else {
        const parsed = parseInt(raw, 10);
        if (!isNaN(parsed)) seconds = parsed;
      }
    }
    return acc + seconds / 60;
  }, 0);

  return {
    totalPlays: history.length,
    totalMinutes: Math.round(totalMinutes),
    topSongs,
    topArtists,
    streakDays: 0,
  };
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-white/40">
      {children}
    </h2>
  );
}

export default function StatsPage() {
  const [history] = useState<Song[]>(() => getHistory());
  const stats = useMemo(() => computeStats(history), [history]);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-16 px-4 py-8">
      {/* Header — clean, minimal, typographic */}
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">Your Year in Music</p>
        <h1 className="text-4xl font-semibold tracking-tight text-white">Listening Stats</h1>
      </header>

      {/* Summary Metrics — High contrast, borderless */}
      <div className="grid gap-8 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <p className="text-5xl font-bold tracking-tighter text-white">{stats.totalPlays.toLocaleString()}</p>
          <p className="text-xs font-semibold uppercase tracking-widest text-white/30">Total plays</p>
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-5xl font-bold tracking-tighter text-white">{stats.totalMinutes.toLocaleString()}</p>
          <p className="text-xs font-semibold uppercase tracking-widest text-white/30">Minutes listened</p>
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-5xl font-bold tracking-tighter text-white">{stats.topArtists.length}</p>
          <p className="text-xs font-semibold uppercase tracking-widest text-white/30">Artists discovered</p>
        </div>
      </div>

      {/* Top Songs */}
      {stats.topSongs.length > 0 && (
        <section className="space-y-6">
          <SectionLabel>Top Songs</SectionLabel>
          <div className="flex flex-col gap-2">
            {stats.topSongs.map((song, i) => (
              <div key={song.videoId} className="group flex items-center gap-5 rounded-2xl p-2 transition-colors hover:bg-white/5">
                <span className="w-8 shrink-0 text-right text-base font-bold tabular-nums text-white/20">
                  {i + 1}
                </span>
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-white/5">
                  {song.thumbnailUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={song.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="truncate font-medium text-white">{song.title}</p>
                  <p className="truncate text-xs text-white/40">
                    {song.artists.map((a) => a.name).join(", ")}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Top Artists */}
      {stats.topArtists.length > 0 && (
        <section className="space-y-6">
          <SectionLabel>Top Artists</SectionLabel>
          <div className="grid gap-3 sm:grid-cols-2">
            {stats.topArtists.map((artist, i) => (
              <div key={artist.name} className="group flex items-center gap-5 rounded-2xl border border-white/[0.03] bg-white/[0.02] p-4 transition-colors hover:bg-white/5">
                <span className="text-base font-bold tabular-nums text-white/20">
                  {i + 1}
                </span>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/5 text-xs font-bold text-white/40 group-hover:bg-white/10 group-hover:text-white">
                  {artist.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="truncate font-medium text-white">{artist.name}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-white/90">{artist.plays}</p>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-white/20">Plays</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {stats.totalPlays === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-20 text-center">
          <p className="text-sm font-medium text-white/70">No data yet</p>
          <p className="text-sm text-white/40">Start listening to build your musical profile.</p>
        </div>
      )}
    </div>
  );
}
