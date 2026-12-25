"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";

import { DriftWall, type DriftWallItem } from "@/components/ui/drift-wall";

/** Moods to browse. The names show at once; `covers` holds the choices for each mood, which fade in as they arrive. */
export function MoodWall({ moods, covers, children }: {
  moods: DriftWallItem[];
  covers: Promise<string[]>[];
  children?: ReactNode;
}) {
  const [images, setImages] = useState<Record<number, string>>({});

  useEffect(() => {
    let current = true;
    // Moods share playlists, so take a cover that no other mood shows yet
    const used = new Set<string>();
    covers.forEach((promise, i) => {
      promise.then((choices) => {
        const cover = choices.find((url) => !used.has(url)) ?? choices[0];
        if (!current || !cover) return;
        used.add(cover);
        setImages((images) => ({ ...images, [i]: cover }));
      }, () => {});
    });
    return () => { current = false; };
  }, [covers]);

  const items = useMemo(() => moods.map((mood, i) => ({ ...mood, image: images[i] })), [moods, images]);

  return (
    <DriftWall
      items={items}
      ariaLabel="Moods and genres"
      tileWidth={232}
      tileHeight={176}
      gap={18}
      radius={20}
      speed={26}
      overlayColor="#0b0b12"
    >
      {children}
    </DriftWall>
  );
}
