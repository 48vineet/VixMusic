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

/** Merge two song arrays, deduplicating by videoId. YT songs come first. */
function mergeSongs(ytSongs: Song[], localSongs: Song[]): Song[] {
  const seen = new Set(ytSongs.map((s) => s.videoId));
  return [...ytSongs, ...localSongs.filter((s) => !seen.has(s.videoId))];
}

// ── Fetch hook ────────────────────────────────────────────────────────────────

function useYTLibrary(type: "liked" | "history") {
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null); // null = unknown

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/library/yt?type=${type}`);
      const data: YTLibraryResponse = await res.json();
      setLoggedIn(data.loggedIn);
      setSongs(data.songs);
    } catch {
      setLoggedIn(false);
      setSongs([]);
    } finally {
      setLoading(false);
    }
  }, [type]);

  useEffect(() => { void load(); }, [load]);

  return { songs, loading, loggedIn, reload: load };
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function LibraryPage() {
  const [tab, setTab] = useState<Tab>("liked");
  const [localHistory, setLocalHistory] = useState<Song[]>([]);
  const [playlists, setPlaylists] = useState<LocalPlaylist[]>([]);
  const [newPlaylistName, setNewPlaylistName] = useState("");

  // Liked songs: store Set drives instant UI updates when heart is tapped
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
  }, [refreshLocal]);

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
    { key: "liked",     label: `Liked Songs${likedSongs.length ? ` (${likedSongs.length})` : ""}` },
    { key: "history",  label: `History${historySongs.length ? ` (${historySongs.length})` : ""}` },
    { key: "playlists", label: "Playlists" },
  ];

  const currentSongs   = tab === "liked" ? likedSongs : tab === "history" ? historySongs : [];
  const currentLoading = tab === "liked" ? isLoadingLiked : tab === "history" ? isLoadingHistory : false;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      {/* Header */}
      <section className="rounded-[2rem] bg-[var(--color-surface)] p-6">
        <p className="text-sm text-white/50">Your Music</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Library</h1>
        {/* YouTube account badge */}
        {loggedIn === true && (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-white/40">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-green-400" />
            Synced with your YouTube Music account
          </p>
        )}
        {loggedIn === false && (
          <p className="mt-1 text-xs text-white/40">
            <Link href="/login" className="text-[var(--color-accent)] underline underline-offset-2">Sign in with YouTube</Link>
            {" "}to see your liked songs and history
          </p>
        )}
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
          <div className="flex gap-3">
            <input
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="New playlist name..."
              className="flex-1 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white outline-none placeholder:text-white/40"
              onKeyDown={(e) => e.key === "Enter" && createPlaylist()}
            />
            <button onClick={createPlaylist} className="rounded-full bg-[var(--color-accent)] px-5 py-2 text-sm font-medium text-white">
              Create
            </button>
          </div>
          {playlists.length === 0 ? (
            <p className="py-10 text-center text-white/50">No playlists yet. Create one above!</p>
          ) : (
            <div className="space-y-2">
              {playlists.map((playlist) => (
                <div key={playlist.id} className="flex items-center gap-4 rounded-xl bg-white/5 px-4 py-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[var(--color-accent)]/20">
                    <svg className="h-6 w-6 text-[var(--color-accent)]" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z" />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-white">{playlist.name}</p>
                    <p className="text-xs text-white/50">{playlist.songs.length} songs</p>
                  </div>
                  <button onClick={() => deletePlaylist(playlist.id)} className="rounded-lg p-2 text-white/40 hover:bg-white/10 hover:text-red-400">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : currentLoading ? (
        /* Loading skeleton */
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 rounded-2xl border border-white/5 bg-white/5 p-3">
              <div className="h-14 w-14 shrink-0 animate-pulse rounded-xl bg-white/10" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-48 animate-pulse rounded bg-white/10" />
                <div className="h-3 w-32 animate-pulse rounded bg-white/10" />
              </div>
            </div>
          ))}
        </div>
      ) : currentSongs.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-16 text-white/50">
          <svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor" className="opacity-30">
            {tab === "liked"
              ? <path d="M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3z" />
              : <path d="M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z" />
            }
          </svg>
          <p className="text-sm">
            {tab === "liked" && (loggedIn ? "No liked songs on your YouTube Music account yet." : "No liked songs yet. Tap ♥ in the player!")}
            {tab === "history" && (loggedIn ? "No history on your YouTube Music account yet." : "No listening history yet. Play something!")}
          </p>
          {!loggedIn && (
            <Link href="/login" className="rounded-full border border-white/15 px-5 py-2 text-sm text-white/60 hover:text-white">
              Sign in to sync with YouTube
            </Link>
          )}
        </div>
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
