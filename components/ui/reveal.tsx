"use client";

import { FadeContent, type FadeContentProps } from "@/components/ui/fade-content";

/**
 * The app's entrance: content drifts in through mist as it scrolls into view.
 * Direct children follow one another; use `stagger={0}` around the rows of long lists.
 */
export function Reveal(props: FadeContentProps) {
  return (
    <FadeContent
      container="#app-scroll"
      effect="mist"
      duration={1.8}
      ease="power2.out"
      stagger={0.1}
      threshold={0.1}
      {...props}
    />
  );
}
