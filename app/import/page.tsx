"use client";

import { useState } from "react";
import { extractPlaylistId } from "@/lib/spotify";
import type { SpotifyTrack, SpotifyPlaylistInfo } from "@/lib/spotify";
import { SongCard } from "@/components/cards/song-card";
import type { Song } from "@/lib/models/types";

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-white/40">
      {children}
    </h2>
  );
}

export default function SpotifyImportPage() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState<SpotifyPlaylistInfo | null>(null);
  const [tracks, setTracks] = useState<SpotifyTrack[]>([]);
  const [matchedSongs, setMatchedSongs] = useState<Song[]>([]);
  const [searching, setSearching] = useState(false);

  const handleImport = async () => {
    setError("");
    setInfo(null);
    setTracks([]);
    setMatchedSongs([]);

    const playlistId = extractPlaylistId(url);
    if (!playlistId) {
      setError("Please enter a valid Spotify playlist URL.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/spotify/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Import failed");
        return;
      }

      setInfo(data.info);
      setTracks(data.tracks ?? []);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const searchOnYouTubeMusic = async () => {
    if (tracks.length === 0) return;
    setSearching(true);
    const results: Song[] = [];

    for (const track of tracks.slice(0, 20)) {
      try {
        const query = `${track.name} ${track.artist}`.trim();
        const res = await fetch(`/api/innertube/search?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        if (data.songs?.length > 0) {
          results.push(data.songs[0]);
        }
      } catch {
        // Skip failed searches
      }
    }

    setMatchedSongs(results);
    setSearching(false);
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-12 px-4 py-8">
      {/* Header — clean, minimal, typographic */}
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">Import</p>
        <h1 className="text-4xl font-semibold tracking-tight text-white">Spotify Import</h1>
      </header>

      {/* Input Section */}
      <div className="flex flex-col gap-4">
        <p className="text-sm text-white/40">
          Paste a Spotify playlist URL to find matching tracks on YouTube Music.
        </p>
        <div className="flex gap-3">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://open.spotify.com/playlist/..."
            className="flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none transition-colors focus:border-white/20 placeholder:text-white/20"
            onKeyDown={(e) => e.key === "Enter" && handleImport()}
          />
          <button
            onClick={handleImport}
            disabled={loading}
            className="rounded-xl bg-white px-8 py-3 text-sm font-semibold text-black transition-transform active:scale-95 disabled:opacity-50"
          >
            {loading ? "Loading..." : "Import"}
          </button>
        </div>
        {error && <p className="text-xs font-medium text-red-400/80">{error}</p>}
      </div>

      {/* Playlist Info */}
      {info && (
        <div className="flex items-center gap-5 rounded-2xl border border-white/[0.03] bg-white/[0.02] p-5">
          {info.thumbnailUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={info.thumbnailUrl} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover shadow-2xl" />
          )}
          <div className="min-w-0">
            <h2 className="truncate text-xl font-semibold text-white">{info.title}</h2>
            <p className="text-xs font-medium uppercase tracking-wider text-white/30">{tracks.length} tracks found</p>
          </div>
        </div>
      )}

      {/* Spotify Tracks List */}
      {tracks.length > 0 && matchedSongs.length === 0 && (
        <section className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <SectionLabel>Spotify Tracks</SectionLabel>
            <button
              onClick={searchOnYouTubeMusic}
              disabled={searching}
              className="rounded-full bg-[var(--color-accent)] px-5 py-2 text-xs font-bold uppercase tracking-wider text-white transition-transform active:scale-95 disabled:opacity-50"
            >
              {searching ? "Searching..." : "Find on YouTube Music"}
            </button>
          </div>
          <div className="flex flex-col gap-1">
            {tracks.slice(0, 30).map((track, i) => (
              <div key={i} className="group flex items-center gap-5 rounded-xl p-2 transition-colors hover:bg-white/5">
                <span className="w-8 shrink-0 text-right text-sm font-bold tabular-nums text-white/20">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{track.name}</p>
                  <p className="truncate text-xs text-white/40">{track.artist}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Matched Results */}
      {matchedSongs.length > 0 && (
        <section className="space-y-6">
          <SectionLabel>
            Matched on YouTube Music ({matchedSongs.length}/{tracks.length})
          </SectionLabel>
          <div className="flex flex-col gap-2">
            {matchedSongs.map((song) => (
              <SongCard key={song.videoId} song={song} queue={matchedSongs} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
