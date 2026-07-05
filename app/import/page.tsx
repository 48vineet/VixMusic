"use client";

import { useState } from "react";
import { extractPlaylistId } from "@/lib/spotify";
import type { SpotifyTrack, SpotifyPlaylistInfo } from "@/lib/spotify";
import { SongCard } from "@/components/cards/song-card";
import type { Song } from "@/lib/models/types";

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
      // Limit to 20 to avoid rate limits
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
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <section className="rounded-[2rem] bg-[var(--color-surface)] p-6">
        <p className="text-sm text-white/50">Import</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Spotify Playlist Import</h1>
      </section>

      <div className="rounded-2xl border border-white/10 bg-white/5 p-6 space-y-4">
        <p className="text-sm text-white/60">
          Paste a Spotify playlist URL to find matching tracks on YouTube Music.
        </p>

        <div className="flex gap-3">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://open.spotify.com/playlist/..."
            className="flex-1 rounded-full border border-white/10 bg-black/40 px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[var(--color-accent)]"
            onKeyDown={(e) => e.key === "Enter" && handleImport()}
          />
          <button
            onClick={handleImport}
            disabled={loading}
            className="rounded-full bg-[var(--color-accent)] px-6 py-3 text-sm font-medium text-white disabled:opacity-50"
          >
            {loading ? "Loading..." : "Import"}
          </button>
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>

      {info && (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
          <div className="flex items-center gap-4">
            {info.thumbnailUrl && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={info.thumbnailUrl} alt="" className="h-16 w-16 rounded-xl object-cover" />
            )}
            <div>
              <h2 className="text-lg font-semibold text-white">{info.title}</h2>
              <p className="text-sm text-white/50">{tracks.length} tracks found</p>
            </div>
          </div>
        </div>
      )}

      {tracks.length > 0 && matchedSongs.length === 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium text-white">Spotify Tracks</h3>
            <button
              onClick={searchOnYouTubeMusic}
              disabled={searching}
              className="rounded-full bg-[var(--color-accent)] px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {searching ? "Searching..." : "Find on YouTube Music"}
            </button>
          </div>
          <div className="space-y-2">
            {tracks.slice(0, 30).map((track, i) => (
              <div key={i} className="flex items-center gap-3 rounded-xl bg-white/5 px-4 py-2">
                <span className="w-6 text-center text-sm text-white/30">{i + 1}</span>
                <div>
                  <p className="text-sm font-medium text-white">{track.name}</p>
                  <p className="text-xs text-white/50">{track.artist}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {matchedSongs.length > 0 && (
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-white">
            Matched on YouTube Music ({matchedSongs.length}/{tracks.length})
          </h3>
          <div className="space-y-2">
            {matchedSongs.map((song) => (
              <SongCard key={song.videoId} song={song} queue={matchedSongs} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
