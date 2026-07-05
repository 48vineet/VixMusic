/**
 * Client-side localStorage helpers for library persistence.
 * No database needed — all state lives in the browser.
 */

import type { Song } from "@/lib/models/types";

const LIKED_KEY = "at_liked";
const HISTORY_KEY = "at_history";
const PLAYLISTS_KEY = "at_playlists";

export interface LocalPlaylist {
  id: string;
  name: string;
  songs: Song[];
  createdAt: number;
}

// ─── Liked Songs ─────────────────────────────────────────────────────────────

export function getLikedSongs(): Song[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(LIKED_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function isLiked(videoId: string): boolean {
  return getLikedSongs().some((s) => s.videoId === videoId);
}

export function toggleLike(song: Song): boolean {
  const liked = getLikedSongs();
  const index = liked.findIndex((s) => s.videoId === song.videoId);
  if (index >= 0) {
    liked.splice(index, 1);
    localStorage.setItem(LIKED_KEY, JSON.stringify(liked));
    return false;
  } else {
    liked.unshift(song);
    localStorage.setItem(LIKED_KEY, JSON.stringify(liked));
    return true;
  }
}

// ─── History ─────────────────────────────────────────────────────────────────

export function getHistory(): Song[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function addToHistory(song: Song) {
  const history = getHistory();
  // Remove duplicates, put new at the front
  const filtered = history.filter((s) => s.videoId !== song.videoId);
  filtered.unshift(song);
  // Cap at 200 entries
  const capped = filtered.slice(0, 200);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(capped));
}

// ─── Playlists ───────────────────────────────────────────────────────────────

export function getPlaylists(): LocalPlaylist[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(PLAYLISTS_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function savePlaylists(playlists: LocalPlaylist[]) {
  localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(playlists));
}

export function createPlaylist(name: string): LocalPlaylist {
  const playlists = getPlaylists();
  const newPlaylist: LocalPlaylist = {
    id: crypto.randomUUID(),
    name,
    songs: [],
    createdAt: Date.now(),
  };
  playlists.push(newPlaylist);
  savePlaylists(playlists);
  return newPlaylist;
}

export function deletePlaylist(id: string) {
  const playlists = getPlaylists().filter((p) => p.id !== id);
  savePlaylists(playlists);
}

export function addSongToPlaylist(playlistId: string, song: Song) {
  const playlists = getPlaylists();
  const playlist = playlists.find((p) => p.id === playlistId);
  if (!playlist) return;
  if (playlist.songs.some((s) => s.videoId === song.videoId)) return;
  playlist.songs.push(song);
  savePlaylists(playlists);
}

export function removeSongFromPlaylist(playlistId: string, videoId: string) {
  const playlists = getPlaylists();
  const playlist = playlists.find((p) => p.id === playlistId);
  if (!playlist) return;
  playlist.songs = playlist.songs.filter((s) => s.videoId !== videoId);
  savePlaylists(playlists);
}
