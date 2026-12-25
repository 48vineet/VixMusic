import { HomeFeed } from "@/components/home/home-feed";
import { SiteFooter } from "@/components/layout/site-footer";
import { TargetCursor } from "@/components/ui/target-cursor";
import { createInnerTube, parseBrowseResponse } from "@/lib/innertube";

// Everything clickable, so songs that load later need no marking. Add `cursor-target` to include anything else.
const CURSOR_TARGETS =
  ":is(a, button, form[role=search], [role=slider], input[type=range], .cursor-target):not(:disabled)";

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
  const greeting = getGreeting();

  return (
    <div className="relative isolate flex min-h-full flex-col md:-mt-[72px]">
      <TargetCursor targetSelector={CURSOR_TARGETS} />
      <HomeFeed sections={sections} greeting={greeting} />
      <SiteFooter />
    </div>
  );
}
