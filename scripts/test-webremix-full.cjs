// Test WEB_REMIX + STS + poToken — the full combo
const { JSDOM } = require("jsdom");
const { BG, buildURL, getHeaders } = require("bgutils-js");
const { Innertube } = require("youtubei.js");

const REQUEST_KEY = "O43z0dpjhgX20SCx4KAo";

async function main() {
  // Setup JSDOM
  const dom = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>', {
    url: "https://www.youtube.com/",
    referrer: "https://www.youtube.com/",
  });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, location: dom.window.location, origin: dom.window.origin });
  if (!Reflect.has(globalThis, "navigator")) Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator });

  // Get visitorData
  const innertube = await Innertube.create({ retrieve_player: false });
  const visitorData = innertube.session.context.client.visitorData;
  console.log("visitorData:", visitorData?.substring(0, 40) + "...");

  // Mint poToken
  const challengeResp = await fetch("https://www.youtube.com/youtubei/v1/att/get?prettyPrint=false", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: "2.20260114.00.00" } }, engagementType: "ENGAGEMENT_TYPE_UNBOUND" }),
  });
  const bg = (await challengeResp.json()).bgChallenge;
  const interpreterUrl = bg.interpreterUrl.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue;
  new Function(await (await fetch("https:" + interpreterUrl)).text())();
  const bgClient = await BG.BotGuardClient.create({ program: bg.program, globalName: bg.globalName, globalObj: globalThis });
  const webPoSignalOutput = [];
  const botguardResponse = await bgClient.snapshot({ webPoSignalOutput });
  const itResp = await fetch(buildURL("GenerateIT"), { method: "POST", headers: getHeaders(), body: JSON.stringify([REQUEST_KEY, botguardResponse]) });
  const itData = await itResp.json();
  const minter = await BG.WebPoMinter.create({ integrityToken: itData[0], estimatedTtlSecs: itData[1] }, webPoSignalOutput);

  const sessionPoToken = await minter.mintAsWebsafeString(visitorData);
  console.log("Session poToken:", sessionPoToken.length, "chars");

  const videos = ["dQw4w9WgXcQ", "kJQP7kiw5Fk", "JGwWNGJdvx8"];
  let passed = 0;

  for (const videoId of videos) {
    const playerPoToken = await minter.mintAsWebsafeString(videoId);
    
    // WEB_REMIX + STS + poToken + visitorData
    const resp = await fetch("https://music.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0",
        "X-Goog-Api-Format-Version": "1",
        "X-YouTube-Client-Name": "67",
        "X-YouTube-Client-Version": "1.20260213.01.00",
        "X-Origin": "https://music.youtube.com",
        "Referer": "https://music.youtube.com/",
        "X-Goog-Visitor-Id": visitorData,
      },
      body: JSON.stringify({
        context: {
          client: { clientName: "WEB_REMIX", clientVersion: "1.20260213.01.00", gl: "US", hl: "en", visitorData },
          request: { internalExperimentFlags: [], useSsl: true },
          user: { lockedSafetyMode: false },
        },
        videoId,
        playlistId: null,
        playbackContext: { contentPlaybackContext: { signatureTimestamp: 20632 } },
        serviceIntegrityDimensions: { poToken: playerPoToken },
      }),
    });
    const data = await resp.json();
    const status = data.playabilityStatus?.status;
    const audio = (data.streamingData?.adaptiveFormats || []).filter(f => f.mimeType?.startsWith("audio/"));
    const audioUrl = audio.filter(f => f.url);
    const audioCipher = audio.filter(f => f.signatureCipher);
    
    let streamOk = false;
    if (audioUrl.length > 0) {
      const url = audioUrl[0].url + "&pot=" + sessionPoToken;
      const sResp = await fetch(url, { headers: { "Range": "bytes=0-16383", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0", "Origin": "https://music.youtube.com", "Referer": "https://music.youtube.com/" } });
      streamOk = sResp.status === 200 || sResp.status === 206;
      if (streamOk) passed++;
    }
    
    console.log(`${videoId}: status=${status} audio=${audio.length}(${audioUrl.length} url, ${audioCipher.length} cipher) stream=${streamOk ? "OK" : "N/A"} | ${data.videoDetails?.title || "?"}`);
  }
  
  console.log(`\nPassed: ${passed}/${videos.length}`);
}

main().catch(e => { console.error("FATAL:", e.message); process.exit(1); });
