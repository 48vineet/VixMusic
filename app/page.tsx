import { HomeFeed } from "@/components/home/home-feed";
import { SiteFooter } from "@/components/layout/site-footer";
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
    <div className="flex min-h-full flex-col md:-mt-[104px]">
      <HomeFeed sections={sections} featured={featured} greeting={greeting} />
      <SiteFooter />
    </div>
  );
}
