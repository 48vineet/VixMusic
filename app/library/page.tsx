"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { SongCard } from "@/components/cards/song-card";
import { usePlayerStore } from "@/lib/player/store";
import type { Song } from "@/lib/models/types";

// ── Types ─────────────────────────────────────────────────────────────────────

type Tab = "liked" | "history" | "playlists";

interface LocalPlaylist {
  id: string;
  name: string;
  songs: Song[];
  createdAt: number;
}

interface YTLibraryResponse {
  songs: Song[];
  loggedIn: boolean;
  error?: string;
}

// ── localStorage helpers ──────────────────────────────────────────────────────

function getStoredSongs(key: string): Song[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(key) ?? "[]"); }
  catch { return []; }
}

function getStoredPlaylists(): LocalPlaylist[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem("at_playlists") ?? "[]"); }
  catch { return []; }
}

function savePlaylists(playlists: LocalPlaylist[]) {
  localStorage.setItem("at_playlists", JSON.stringify(playlists));
}

function IconPlaylist() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
      <path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z" />
    </svg>
  );
}

function IconDelete() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6" />
    </svg>
  );
}

export default function LibraryPage() {
  const [tab, setTab] = useState<Tab>("liked");
  const [history, setHistory] = useState<Song[]>([]);
  const [playlists, setPlaylists] = useState<LocalPlaylist[]>([]);
  const [newPlaylistName, setNewPlaylistName] = useState("");

  const likedIds = usePlayerStore((s) => s.likedIds);
  const [localLiked, setLocalLiked] = useState<Song[]>([]);
  useEffect(() => { setLocalLiked(getStoredSongs("at_liked")); }, [likedIds]);

  // YouTube Music liked songs + history (requires login)
  const ytLiked = useYTLibrary("liked");
  const ytHistory = useYTLibrary("history");

  // Merged lists: YT first, local fills gaps
  const likedSongs = mergeSongs(ytLiked.songs, localLiked);
  const historySongs = mergeSongs(ytHistory.songs, localHistory);

  // Local history + playlists from localStorage
  const refreshLocal = useCallback(() => {
    setLocalHistory(getStoredSongs("at_history"));
    setPlaylists(getStoredPlaylists());
  }, []);

  useEffect(() => {
    refreshLocal();
    window.addEventListener("focus", refreshLocal);
    window.addEventListener("storage", refreshLocal);
    return () => {
      window.removeEventListener("focus", refreshLocal);
      window.removeEventListener("storage", refreshLocal);
    };
  }, [refresh]);

  const [likedList, setLikedList] = useState<Song[]>([]);
  useEffect(() => {
    setLikedList(getStoredSongs("at_liked"));
  }, [likedIds]);

  const createPlaylist = () => {
    if (!newPlaylistName.trim()) return;
    const updated = [...playlists, {
      id: crypto.randomUUID(), name: newPlaylistName.trim(), songs: [], createdAt: Date.now(),
    }];
    savePlaylists(updated);
    setPlaylists(updated);
    setNewPlaylistName("");
  };

  const deletePlaylist = (id: string) => {
    const updated = playlists.filter((p) => p.id !== id);
    savePlaylists(updated);
    setPlaylists(updated);
  };

  const isLoadingLiked = ytLiked.loading;
  const isLoadingHistory = ytHistory.loading;
  const loggedIn = ytLiked.loggedIn; // same session for both

  const tabs: { key: Tab; label: string }[] = [
    { key: "liked", label: "Liked" },
    { key: "history", label: "History" },
    { key: "playlists", label: "Playlists" },
  ];

  const currentSongs   = tab === "liked" ? likedSongs : tab === "history" ? historySongs : [];
  const currentLoading = tab === "liked" ? isLoadingLiked : tab === "history" ? isLoadingHistory : false;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-12 px-4 py-8">
      {/* Header — clean, minimal, typographic */}
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">Your Music</p>
        <h1 className="text-4xl font-semibold tracking-tight text-white">Library</h1>
      </header>

      {/* Tabs — minimal ghost pills */}
      <div className="flex items-center gap-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-full px-5 py-2 text-sm font-medium transition-all ${tab === t.key
                ? "bg-white/10 text-white"
                : "text-white/40 hover:text-white/70"
              }`}
          >
            {t.label}
            {t.key === "liked" && likedList.length > 0 && <span className="ml-2 opacity-40">{likedList.length}</span>}
            {t.key === "history" && history.length > 0 && <span className="ml-2 opacity-40">{history.length}</span>}
          </button>
        ))}
      </div>

      {/* Content Area */}
      <div className="min-h-[40vh]">
        {tab === "playlists" ? (
          <div className="flex flex-col gap-8">
            {/* Create playlist input */}
            <div className="flex max-w-md gap-3">
              <input
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="New playlist name..."
                className="flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-white/20 placeholder:text-white/20"
                onKeyDown={(e) => e.key === "Enter" && createPlaylist()}
              />
              <button
                onClick={createPlaylist}
                className="rounded-xl bg-white px-6 py-2.5 text-sm font-semibold text-black transition-transform active:scale-95"
              >
                Create
              </button>
            </div>

            {playlists.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-16 text-center">
                <p className="text-sm font-medium text-white/70">No playlists yet</p>
                <p className="text-sm text-white/40">Create your first playlist above to start organizing.</p>
              </div>
            ) : (
              <div className="grid gap-2">
                {playlists.map((playlist) => (
                  <div
                    key={playlist.id}
                    className="group flex items-center gap-4 rounded-2xl border border-transparent p-3 transition-colors hover:bg-white/5"
                  >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/5 text-white/40 group-hover:bg-white/10 group-hover:text-white">
                      <IconPlaylist />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="truncate font-medium text-white">{playlist.name}</p>
                      <p className="text-xs text-white/30">{playlist.songs.length} songs</p>
                    </div>
                    <button
                      onClick={() => deletePlaylist(playlist.id)}
                      className="rounded-xl p-2.5 text-white/20 transition-colors hover:bg-red-500/10 hover:text-red-400"
                      title="Delete playlist"
                    >
                      <IconDelete />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : currentSongs.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-16 text-center">
            <p className="text-sm font-medium text-white/70">
              {tab === "liked" ? "No liked songs" : "No history"}
            </p>
            <p className="text-sm text-white/40">
              {tab === "liked"
                ? "Tap the heart on any track to save it here."
                : "Songs you listen to will appear here automatically."}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {currentSongs.map((song) => (
              <SongCard key={song.videoId} song={song} queue={currentSongs} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
