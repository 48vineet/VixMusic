/**
 * Automated test: Mint poToken via in-process minter, call WEB_REMIX player
 * for 10 video IDs, verify each returns a stream URL, and probe the stream.
 *
 * Run with: npx tsx scripts/test-potoken.ts
 */

/* eslint-disable no-console */

// Must be first — sets up JSDOM globals before bgutils-js loads
import { PoTokenMinter } from "../lib/potoken/mint";

const INNERTUBE_API_KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
const WEB_REMIX_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const TEST_VIDEOS = [
  { id: "dQw4w9WgXcQ", name: "Rick Astley - Never Gonna Give You Up" },
  { id: "kJQP7kiw5Fk", name: "Luis Fonsi - Despacito" },
  { id: "9bZkp7q19f0", name: "PSY - Gangnam Style" },
  { id: "fJ9rUzIMcZQ", name: "Queen - Bohemian Rhapsody" },
  { id: "JGwWNGJdvx8", name: "Ed Sheeran - Shape of You" },
  { id: "RgKAFK5djSk", name: "Wiz Khalifa - See You Again" },
  { id: "CevxZvSJLk8", name: "Katy Perry - Roar" },
  { id: "OPf0YbXqDm0", name: "Mark Ronson - Uptown Funk" },
  { id: "YQHsXMglC9A", name: "Adele - Hello" },
  { id: "hT_nvWreIhg", name: "OneRepublic - Counting Stars" },
];

interface TestResult {
  videoId: string;
  name: string;
  passed: boolean;
  client: string;
  reason: string;
  streamStatus?: number;
}

async function testVideo(
  videoId: string,
  name: string,
  tokens: { playerPoToken: string; streamPoToken: string; visitorData: string },
): Promise<TestResult> {
  const { playerPoToken, streamPoToken, visitorData } = tokens;

  try {
    const body = JSON.stringify({
      context: {
        client: {
          clientName: "WEB_REMIX",
          clientVersion: "1.20250312.01.00",
          platform: "DESKTOP",
          hl: "en",
          gl: "US",
          visitorData,
        },
      },
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
      serviceIntegrityDimensions: { poToken: playerPoToken },
    });

    const resp = await fetch(
      `https://music.youtube.com/youtubei/v1/player?key=${INNERTUBE_API_KEY}&prettyPrint=false`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": WEB_REMIX_UA,
          "X-Youtube-Client-Name": "67",
          "X-Youtube-Client-Version": "1.20250312.01.00",
          "Origin": "https://music.youtube.com",
          "Referer": "https://music.youtube.com/",
          "X-Goog-Visitor-Id": visitorData,
        },
        body,
      },
    );

    const data = await resp.json();
    const status = data.playabilityStatus?.status;

    if (status !== "OK") {
      return { videoId, name, passed: false, client: "WEB_REMIX", reason: `status=${status}: ${data.playabilityStatus?.reason ?? "unknown"}` };
    }

    const audioFormats = (data.streamingData?.adaptiveFormats ?? [])
      .filter((f: Record<string, unknown>) => (f.mimeType as string)?.startsWith("audio/") && f.url)
      .sort((a: Record<string, unknown>, b: Record<string, unknown>) => ((b.bitrate as number) ?? 0) - ((a.bitrate as number) ?? 0));

    if (audioFormats.length === 0) {
      return { videoId, name, passed: false, client: "WEB_REMIX", reason: "No audio URLs in response" };
    }

    // Probe the stream (first 16KB) with pot appended
    let streamUrl = audioFormats[0].url as string;
    streamUrl += `&pot=${streamPoToken}`;

    const streamResp = await fetch(streamUrl, {
      headers: {
        "User-Agent": WEB_REMIX_UA,
        "Origin": "https://music.youtube.com",
        "Referer": "https://music.youtube.com/",
        "Range": "bytes=0-16383",
      },
    });

    if (streamResp.status !== 206 && streamResp.status !== 200) {
      return { videoId, name, passed: false, client: "WEB_REMIX", reason: `Stream probe returned ${streamResp.status}`, streamStatus: streamResp.status };
    }

    const bytes = await streamResp.arrayBuffer();
    return { videoId, name, passed: true, client: "WEB_REMIX", reason: `OK (${audioFormats[0].mimeType}, ${audioFormats[0].bitrate}bps, probed ${bytes.byteLength}B)`, streamStatus: streamResp.status };
  } catch (error) {
    return { videoId, name, passed: false, client: "WEB_REMIX", reason: `Error: ${error instanceof Error ? error.message : error}` };
  }
}

async function main() {
  console.log("=== PoToken Minting Test ===\n");

  // Step 1: Initialize minter and get tokens
  console.log("Initializing PoTokenMinter...");
  const minter = PoTokenMinter.getInstance();

  const session = await minter.getSessionToken();
  if (!session) {
    console.error("FATAL: Failed to get session token. Minter stats:", minter.stats);
    process.exit(1);
  }
  console.log(`Session token obtained (visitorData: ${session.visitorData.substring(0, 30)}...)`);
  console.log(`Session poToken: ${session.poToken.substring(0, 40)}...`);
  console.log("");

  // Step 2: Test each video
  const results: TestResult[] = [];
  for (const video of TEST_VIDEOS) {
    process.stdout.write(`Testing ${video.id} (${video.name})... `);

    const playerToken = await minter.getPlayerToken(video.id);
    if (!playerToken) {
      results.push({ videoId: video.id, name: video.name, passed: false, client: "WEB_REMIX", reason: "Failed to mint player token" });
      console.log("FAIL (no player token)");
      continue;
    }

    const result = await testVideo(video.id, video.name, {
      playerPoToken: playerToken,
      streamPoToken: session.poToken,
      visitorData: session.visitorData,
    });

    results.push(result);
    console.log(result.passed ? `PASS` : `FAIL (${result.reason})`);
  }

  // Step 3: Summary
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed);

  console.log(`\n=== Results: ${passed}/${TEST_VIDEOS.length} passed ===\n`);

  if (failed.length > 0) {
    console.log("Failures:");
    for (const f of failed) {
      console.log(`  ${f.videoId} (${f.name}): ${f.reason}`);
    }
  }

  console.log("\nMinter stats:", minter.stats);
  process.exit(failed.length > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
