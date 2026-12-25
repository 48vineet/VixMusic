"use client";

import { useEffect, useMemo, useState } from "react";
import { HomeHero, HomeHeroPlaceholder, type Suggestion } from "@/components/home/home-hero";
import { HomeShelves } from "@/components/home/home-shelves";
import { getUpNext } from "@/lib/player/up-next";
import { getHistory } from "@/lib/storage";
import type { HomeSection, Song } from "@/lib/models/types";

const MAX_SEEDS = 3;
const SHELF_SIZE = 16;
const HERO_SIZE = 8;
/** How long the hero waits for personal suggestions before showing general ones. */
const HERO_WAIT_MS = 6000;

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

/** Takes one song from each section in turn, so the hero mixes all of them. */
function pickSuggestions(sections: HomeSection[], reason?: string): Suggestion[] {
  const seen = new Set<string>();
  const suggestions: Suggestion[] = [];
  const longest = Math.max(0, ...sections.map((section) => section.items.length));
  for (let i = 0; i < longest; i++) {
    for (const section of sections) {
      const item = section.items[i];
      if (!item || !("videoId" in item) || seen.has(item.videoId)) continue;
      seen.add(item.videoId);
      suggestions.push({ song: item, reason: reason ?? section.title });
      if (suggestions.length === HERO_SIZE) return suggestions;
    }
  }
  return suggestions;
}

/** Listening history lives in localStorage, so this can only run in the browser. */
function useRecentListening(hasGeneral: boolean) {
  const [sections, setSections] = useState<HomeSection[]>([]);
  /** Undefined while loading; empty when there is nothing personal to suggest. */
  const [suggestions, setSuggestions] = useState<Suggestion[]>();

  useEffect(() => {
    let cancelled = false;
    // Whatever the hero shows first stays, so it never changes under the pointer
    const suggest = (next: Suggestion[]) => {
      if (!cancelled) setSuggestions((current) => current ?? next);
    };
    // Without general suggestions there is nothing to fall back to, so keep waiting
    const timer = hasGeneral ? setTimeout(() => suggest([]), HERO_WAIT_MS) : undefined;

    async function load() {
      const history = getHistory();
      await Promise.resolve();
      if (cancelled) return;
      if (!history.length) {
        suggest([]);
        return;
      }
      const recent = { title: "Listen again", items: history.slice(0, SHELF_SIZE) };
      setSections([recent]);

      const recommendations = await buildRecommendations(history);
      if (cancelled) return;
      setSections([...recommendations, recent]);
      suggest(pickSuggestions(recommendations));
    }

    void load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [hasGeneral]);

  return { sections, suggestions };
}

export function HomeFeed({ sections, greeting }: { sections: HomeSection[]; greeting: string }) {
  const general = useMemo(() => pickSuggestions(sections, "Suggested for you"), [sections]);
  const recent = useRecentListening(general.length > 0);
  const suggestions = recent.suggestions?.length ? recent.suggestions : general;
  const allSections = [...recent.sections, ...sections];

  return (
    <div>
      {!recent.suggestions ? (
        <HomeHeroPlaceholder greeting={greeting} />
      ) : suggestions.length > 0 ? (
        <HomeHero suggestions={suggestions} greeting={greeting} />
      ) : (
        // Keeps the shelves clear of the search bar
        <div className="pt-14 md:pt-24" />
      )}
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
