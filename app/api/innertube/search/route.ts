import { NextResponse } from "next/server";

import { createInnerTube, parseSearchResponse } from "@/lib/innertube";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q");

  if (!query) {
    return NextResponse.json({ error: "q is required" }, { status: 400 });
  }

  try {
    const innertube = await createInnerTube();
    const response = await innertube.search(query);
    return NextResponse.json(parseSearchResponse(response));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Search failed" },
      { status: 500 },
    );
  }
}
