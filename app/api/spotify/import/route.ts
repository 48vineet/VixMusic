import { NextRequest, NextResponse } from "next/server";

/**
 * Spotify playlist import via embed page scraping.
 * Fetches the Spotify embed page server-side to bypass CORS.
 */
export async function POST(request: NextRequest) {
  const { url } = await request.json();

  if (!url || !url.includes("spotify.com/playlist/")) {
    return NextResponse.json({ error: "Invalid Spotify playlist URL" }, { status: 400 });
  }

  try {
    // Use Spotify's embed endpoint to get track listing
    const playlistId = url.match(/playlist\/([a-zA-Z0-9]+)/)?.[1];
    if (!playlistId) {
      return NextResponse.json({ error: "Could not extract playlist ID" }, { status: 400 });
    }

    const embedUrl = `https://open.spotify.com/embed/playlist/${playlistId}`;
    const response = await fetch(embedUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    });

    if (!response.ok) {
      return NextResponse.json({ error: "Failed to fetch Spotify playlist" }, { status: 502 });
    }

    const html = await response.text();

    // Extract track data from the embed page's JSON
    const tracks: Array<{ name: string; artist: string; album: string }> = [];

    // Look for resource data in the embed HTML
    const scriptMatch = html.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (scriptMatch) {
      try {
        const data = JSON.parse(scriptMatch[1]);
        const items = data?.props?.pageProps?.state?.data?.entity?.trackList ?? [];
        for (const item of items) {
          tracks.push({
            name: item.title ?? "",
            artist: item.subtitle ?? "",
            album: "",
          });
        }
      } catch {
        // Fallback: parse from meta tags or structured data
      }
    }

    // Fallback: try to parse track titles from the HTML
    if (tracks.length === 0) {
      const titleMatches = html.matchAll(/data-testid="tracklist-row"[^>]*>[\s\S]*?<span[^>]*>(.*?)<\/span>/g);
      for (const match of titleMatches) {
        if (match[1]) {
          tracks.push({ name: match[1], artist: "", album: "" });
        }
      }
    }

    // Get playlist info via oEmbed
    const oembedRes = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`,
    );
    const info = oembedRes.ok
      ? await oembedRes.json().then((d: { title?: string; description?: string; thumbnail_url?: string }) => ({
          title: d.title ?? "Spotify Playlist",
          description: d.description ?? "",
          thumbnailUrl: d.thumbnail_url ?? "",
        }))
      : null;

    return NextResponse.json({ info, tracks });
  } catch (error) {
    return NextResponse.json(
      { error: "Spotify import failed", detail: String(error) },
      { status: 500 },
    );
  }
}
