"use client";

import { HomeHero } from "@/components/home/home-hero";
import { HomeShelves } from "@/components/home/home-shelves";
import { usePlayerStore } from "@/lib/player/store";
import type { HomeSection, Song } from "@/lib/models/types";

function useHomeQueue(sections: HomeSection[], featured: Song | null) {
  const currentTrack = usePlayerStore((state) => state.currentTrack);
  const songs = sections.flatMap((section) => section.items.filter((item): item is Song => "videoId" in item));
  const heroSong = featured ?? currentTrack;
  const queue = songs.length ? songs : heroSong ? [heroSong] : [];
  return { heroSong, queue };
}

export function HomeFeed({ sections, featured, greeting }: { sections: HomeSection[]; featured: Song | null; greeting: string }) {
  const { heroSong, queue } = useHomeQueue(sections, featured);
  return (
    <div>
      {heroSong && <HomeHero song={heroSong} queue={queue} greeting={greeting} />}
      {sections.length ? (
        <HomeShelves sections={sections} queue={queue} />
      ) : (
        <p className="relative z-10 rounded-xl border border-white/[0.07] bg-white/[0.025] p-5 text-sm text-white/50">
          Music feed unavailable — use Search to find tracks.
        </p>
      )}
    </div>
  );
}
