import { NextResponse } from "next/server";

import { createInnerTube, parseBrowseResponse } from "@/lib/innertube";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const browseId = searchParams.get("browseId") ?? undefined;
  const params = searchParams.get("params") ?? undefined;

  try {
    const innertube = await createInnerTube();
    const response = await innertube.browse(browseId, params);
    return NextResponse.json(parseBrowseResponse(response));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Browse failed" },
      { status: 500 },
    );
  }
}
