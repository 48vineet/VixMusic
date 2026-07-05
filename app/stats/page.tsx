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

  // Estimate total minutes (assume average song is ~3.5 min if no duration)
  const totalMinutes = history.reduce((acc, song) => {
    const raw = song.duration;
    let seconds = 210; // default ~3.5 min
    if (raw) {
      if (raw.includes(":")) {
        // Format "M:SS" or "H:MM:SS"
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
    streakDays: 0, // Would need date tracking for real streaks
  };
}

export default function StatsPage() {
  const [history] = useState<Song[]>(() => getHistory());

  const stats = useMemo(() => computeStats(history), [history]);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8">
      {/* Header */}
      <section className="rounded-[2rem] bg-[var(--color-surface)] p-6">
        <p className="text-sm text-white/50">Your Year in Music</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Listening Stats</h1>
      </section>

      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-center">
          <p className="text-4xl font-bold text-[var(--color-accent)]">{stats.totalPlays}</p>
          <p className="mt-1 text-sm text-white/60">Total plays</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-center">
          <p className="text-4xl font-bold text-[var(--color-accent)]">{stats.totalMinutes.toLocaleString()}</p>
          <p className="mt-1 text-sm text-white/60">Minutes listened</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-center">
          <p className="text-4xl font-bold text-[var(--color-accent)]">{stats.topArtists.length}</p>
          <p className="mt-1 text-sm text-white/60">Artists discovered</p>
        </div>
      </div>

      {/* Top Songs */}
      {stats.topSongs.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-white">Top Songs</h2>
          <div className="space-y-2">
            {stats.topSongs.map((song, i) => (
              <div key={song.videoId} className="flex items-center gap-4 rounded-xl bg-white/5 px-4 py-3">
                <span className="w-8 text-center text-lg font-bold text-white/30">{i + 1}</span>
                <div className="h-10 w-10 overflow-hidden rounded-lg bg-white/10">
                  {song.thumbnailUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={song.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="truncate font-medium text-white">{song.title}</p>
                  <p className="truncate text-sm text-white/50">
                    {song.artists.map((a) => a.name).join(", ")}
                  </p>
                </div>
                <span className="text-sm text-white/40">{song.playCount} plays</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Top Artists */}
      {stats.topArtists.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-white">Top Artists</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {stats.topArtists.map((artist, i) => (
              <div key={artist.name} className="flex items-center gap-4 rounded-xl bg-white/5 px-4 py-3">
                <span className="w-8 text-center text-lg font-bold text-white/30">{i + 1}</span>
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-accent)]/20">
                  <span className="text-sm font-semibold text-[var(--color-accent)]">
                    {artist.name.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div className="flex-1">
                  <p className="font-medium text-white">{artist.name}</p>
                </div>
                <span className="text-sm text-white/40">{artist.plays} plays</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {stats.totalPlays === 0 && (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-center text-white/50">
          Start listening to see your stats here!
        </div>
      )}
    </div>
  );
}
