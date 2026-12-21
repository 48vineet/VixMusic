import { HomeFeed } from "@/components/home/home-feed";
import { SiteFooter } from "@/components/layout/site-footer";
import { LiquidEffectAnimation } from "@/components/ui/liquid-effect-animation";
import type { Song } from "@/lib/models/types";
import { createInnerTube, parseBrowseResponse } from "@/lib/innertube";

async function getBrowseData() {
  try {
    const innertube = await createInnerTube();
    const response = await innertube.browse();
    return parseBrowseResponse(response);
  } catch {
    return null;
  }
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default async function Home() {
  const data = await getBrowseData();
  const sections = data?.sections ?? [];
  const featured = sections
    .flatMap((section) => section.items)
    .find((item): item is Song => "videoId" in item) ?? null;
  const greeting = getGreeting();

  return (
    <div className="relative isolate flex min-h-full flex-col md:-mt-[72px]">
      {/* Fills the page edge to edge (undoing main's padding) and stays put while content scrolls */}
      <div className="pointer-events-none absolute -inset-x-4 -bottom-28 -top-6 -z-10 md:-inset-x-6">
        <div className="sticky top-0 h-dvh">
          <LiquidEffectAnimation className="absolute inset-0" />
          <div className="absolute inset-0 bg-[#101012]/55" />
        </div>
      </div>
      <HomeFeed sections={sections} featured={featured} greeting={greeting} />
      <SiteFooter />
    </div>
  );
}
