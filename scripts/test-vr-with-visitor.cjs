// Test: ANDROID_VR with visitorData header (it needs this to avoid LOGIN_REQUIRED)
const { JSDOM } = require("jsdom");
const { Innertube } = require("youtubei.js");

async function main() {
  // Setup JSDOM
  const dom = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>', { url: "https://www.youtube.com/", referrer: "https://www.youtube.com/" });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location, origin: dom.window.origin });
  if (!Reflect.has(globalThis, "navigator")) Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator });

  const innertube = await Innertube.create({ retrieve_player: false });
  const visitorData = innertube.session.context.client.visitorData;
  console.log("visitorData:", visitorData?.substring(0, 40) + "...");

  const videos = ["dQw4w9WgXcQ", "kJQP7kiw5Fk", "JGwWNGJdvx8", "fJ9rUzIMcZQ", "9bZkp7q19f0"];
  let passed = 0;

  for (const videoId of videos) {
    // ANDROID_VR 1.37 with visitorData
    const resp = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "com.google.android.apps.youtube.vr.oculus/1.37 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1; Cronet/107.0.5284.2)",
        "X-YouTube-Client-Name": "28",
        "X-YouTube-Client-Version": "1.37",
        "X-Goog-Visitor-Id": visitorData,
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "ANDROID_VR",
            clientVersion: "1.37",
            osName: "Android",
            osVersion: "12",
            deviceMake: "Oculus",
            deviceModel: "Quest 3",
            androidSdkVersion: "32",
            visitorData: visitorData,
          },
        },
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
      }),
    });
    const data = await resp.json();
    const status = data.playabilityStatus?.status;
    const audio = (data.streamingData?.adaptiveFormats || []).filter(f => f.mimeType?.startsWith("audio/") && f.url);
    
    let streamOk = false;
    if (audio.length > 0) {
      const best = audio.sort((a, b) => b.bitrate - a.bitrate)[0];
      const sResp = await fetch(best.url, {
        headers: { "User-Agent": "com.google.android.apps.youtube.vr.oculus/1.37", "Range": "bytes=0-16383" },
      });
      streamOk = sResp.status === 200 || sResp.status === 206;
      if (streamOk) passed++;
    }
    
    console.log(`${streamOk ? "✓" : "✗"} ${videoId}: ${status} | ${audio.length} audio | stream=${streamOk} | ${data.videoDetails?.title || data.playabilityStatus?.reason || "?"}`);
  }
  
  console.log(`\nPassed: ${passed}/${videos.length}`);
}

main().catch(e => { console.error("FATAL:", e.message); process.exit(1); });
