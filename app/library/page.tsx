"use client";

import { useEffect, useState, useCallback } from "react";
import { SongCard } from "@/components/cards/song-card";
import { usePlayerStore } from "@/lib/player/store";
import type { Song } from "@/lib/models/types";

type Tab = "liked" | "history" | "playlists";

interface LocalPlaylist {
  id: string;
  name: string;
  songs: Song[];
  createdAt: number;
}

function getStoredSongs(key: string): Song[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
}

function getStoredPlaylists(): LocalPlaylist[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem("at_playlists") ?? "[]");
  } catch {
    return [];
  }
}

function savePlaylists(playlists: LocalPlaylist[]) {
  localStorage.setItem("at_playlists", JSON.stringify(playlists));
}

export default function LibraryPage() {
  const [tab, setTab] = useState<Tab>("liked");
  // History and playlists come from localStorage
  const [history, setHistory] = useState<Song[]>([]);
  const [playlists, setPlaylists] = useState<LocalPlaylist[]>([]);
  const [newPlaylistName, setNewPlaylistName] = useState("");

  // Liked songs come from the player store so they update instantly when the
  // heart button in the player bar is tapped — no need to re-read localStorage.
  const likedIds = usePlayerStore((s) => s.likedIds);

  const refresh = useCallback(() => {
    setHistory(getStoredSongs("at_history"));
    setPlaylists(getStoredPlaylists());
  }, []);

  // Initial load + re-read when the window regains focus (handles same-tab updates)
  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [refresh]);

  // Re-read liked songs from localStorage whenever likedIds changes in the store
  // (the store keeps the Set in sync, but the array lives in localStorage)
  const [likedList, setLikedList] = useState<Song[]>([]);
  useEffect(() => {
    setLikedList(getStoredSongs("at_liked"));
  }, [likedIds]);

  const createPlaylist = () => {
    if (!newPlaylistName.trim()) return;
    const updated = [
      ...playlists,
      { id: crypto.randomUUID(), name: newPlaylistName.trim(), songs: [], createdAt: Date.now() },
    ];
    savePlaylists(updated);
    setPlaylists(updated);
    setNewPlaylistName("");
  };

  const deletePlaylist = (id: string) => {
    const updated = playlists.filter((p) => p.id !== id);
    savePlaylists(updated);
    setPlaylists(updated);
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "liked", label: `Liked Songs${likedList.length ? ` (${likedList.length})` : ""}` },
    { key: "history", label: `History${history.length ? ` (${history.length})` : ""}` },
    { key: "playlists", label: "Playlists" },
  ];

  const currentSongs = tab === "liked" ? likedList : tab === "history" ? history : [];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      {/* Header */}
      <section className="rounded-[2rem] bg-[var(--color-surface)] p-6">
        <p className="text-sm text-white/50">Your Music</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Library</h1>
      </section>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.key
                ? "bg-[var(--color-accent)] text-white"
                : "bg-white/5 text-white/60 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {tab === "playlists" ? (
        <div className="space-y-4">
          {/* Create playlist */}
          <div className="flex gap-3">
            <input
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="New playlist name..."
              className="flex-1 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white outline-none placeholder:text-white/40"
              onKeyDown={(e) => e.key === "Enter" && createPlaylist()}
            />
            <button
              onClick={createPlaylist}
              className="rounded-full bg-[var(--color-accent)] px-5 py-2 text-sm font-medium text-white"
            >
              Create
            </button>
          </div>

          {playlists.length === 0 ? (
            <p className="py-10 text-center text-white/50">No playlists yet. Create one above!</p>
          ) : (
            <div className="space-y-2">
              {playlists.map((playlist) => (
                <div
                  key={playlist.id}
                  className="flex items-center gap-4 rounded-xl bg-white/5 px-4 py-3"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[var(--color-accent)]/20">
                    <svg className="h-6 w-6 text-[var(--color-accent)]" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z" />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-white">{playlist.name}</p>
                    <p className="text-xs text-white/50">{playlist.songs.length} songs</p>
                  </div>
                  <button
                    onClick={() => deletePlaylist(playlist.id)}
                    className="rounded-lg p-2 text-white/40 hover:bg-white/10 hover:text-red-400"
                  >
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : currentSongs.length === 0 ? (
        <p className="py-10 text-center text-white/50">
          {tab === "liked" && "No liked songs yet. Tap the ♥ in the player!"}
          {tab === "history" && "No listening history yet. Play something!"}
        </p>
      ) : (
        <div className="space-y-2">
          {currentSongs.map((song) => (
            <SongCard key={song.videoId} song={song} queue={currentSongs} />
          ))}
        </div>
      )}
    </div>
  );
}
