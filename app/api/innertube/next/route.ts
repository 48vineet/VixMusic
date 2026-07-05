import { NextResponse } from "next/server";

import { createInnerTube, parseNextResponse } from "@/lib/innertube";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const videoId = searchParams.get("videoId");
  const playlistId = searchParams.get("playlistId") ?? undefined;

  if (!videoId) {
    return NextResponse.json({ error: "videoId is required" }, { status: 400 });
  }

  try {
    const innertube = await createInnerTube();
    const response = await innertube.next(videoId, playlistId);
    return NextResponse.json({ songs: parseNextResponse(response) });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Queue lookup failed" },
      { status: 500 },
    );
  }
}
