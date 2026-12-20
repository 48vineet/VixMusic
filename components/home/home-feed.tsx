"use client";

import { useEffect, useState } from "react";
import { HomeHero } from "@/components/home/home-hero";
import { HomeShelves } from "@/components/home/home-shelves";
import { getUpNext } from "@/lib/player/up-next";
import { getHistory } from "@/lib/storage";
import type { HomeSection, Song } from "@/lib/models/types";

const MAX_SEEDS = 3;
const SHELF_SIZE = 16;

/** Most recent songs, one per artist so the shelves differ from each other. */
function pickSeeds(history: Song[]): Song[] {
  const artists = new Set<string>();
  const seeds: Song[] = [];
  for (const song of history) {
    const artist = song.artists[0]?.name ?? song.videoId;
    if (artists.has(artist)) continue;
    artists.add(artist);
    seeds.push(song);
    if (seeds.length === MAX_SEEDS) break;
  }
  return seeds;
}

async function buildRecommendations(history: Song[]): Promise<HomeSection[]> {
  const seeds = pickSeeds(history);
  const similar = await Promise.all(seeds.map((seed) => getUpNext(seed.videoId)));
  const shown = new Set(history.slice(0, SHELF_SIZE).map((song) => song.videoId));

  return seeds.flatMap((seed, index) => {
    const items = similar[index].filter((song) => !shown.has(song.videoId)).slice(0, SHELF_SIZE);
    items.forEach((song) => shown.add(song.videoId));
    return items.length ? [{ title: `Because you played ${seed.title}`, items }] : [];
  });
}

/** Listening history lives in localStorage, so this can only run in the browser. */
function useRecentListening() {
  const [lastPlayed, setLastPlayed] = useState<Song | null>(null);
  const [sections, setSections] = useState<HomeSection[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const history = getHistory();
      if (!history.length) return;
      const recent = { title: "Listen again", items: history.slice(0, SHELF_SIZE) };

      await Promise.resolve();
      if (cancelled) return;
      setLastPlayed(history[0]);
      setSections([recent]);

      const recommendations = await buildRecommendations(history);
      if (!cancelled) setSections([...recommendations, recent]);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return { lastPlayed, sections };
}

export function HomeFeed({ sections, featured, greeting }: { sections: HomeSection[]; featured: Song | null; greeting: string }) {
  const recent = useRecentListening();
  const heroSong = recent.lastPlayed ?? featured;
  const allSections = [...recent.sections, ...sections];

  return (
    <div>
      {heroSong && <HomeHero song={heroSong} greeting={greeting} />}
      {allSections.length ? (
        <HomeShelves sections={allSections} />
      ) : (
        <p className="relative z-10 rounded-xl border border-white/[0.07] bg-white/[0.025] p-5 text-sm text-white/50">
          Music feed unavailable — use Search to find tracks.
        </p>
      )}
    </div>
  );
}
