// Quick integration test for the BotGuard pipeline using CommonJS require
const { JSDOM } = require("jsdom");
const { BG, buildURL, getHeaders } = require("bgutils-js");

async function main() {
  console.log("Setting up JSDOM...");
  const dom = new JSDOM(
    '<!DOCTYPE html><html lang="en"><head><title></title></head><body></body></html>',
    { url: "https://www.youtube.com/", referrer: "https://www.youtube.com/" }
  );
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    location: dom.window.location,
    origin: dom.window.origin,
  });
  if (!Reflect.has(globalThis, "navigator")) {
    Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator });
  }

  console.log("Fetching challenge from /att/get...");
  const resp = await globalThis.fetch("https://www.youtube.com/youtubei/v1/att/get?prettyPrint=false", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    },
    body: JSON.stringify({
      context: { client: { clientName: "WEB", clientVersion: "2.20250312.04.00" } },
      engagementType: "ENGAGEMENT_TYPE_UNBOUND",
    }),
  });

  const data = await resp.json();
  if (!data.bgChallenge) {
    console.error("No bgChallenge in response:", JSON.stringify(data).substring(0, 200));
    process.exit(1);
  }
  console.log("Challenge received:", data.bgChallenge.globalName);

  // Fetch interpreter script
  const scriptUrl = data.bgChallenge.interpreterUrl.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue;
  console.log("Fetching interpreter from:", scriptUrl.substring(0, 60) + "...");
  const scriptResp = await globalThis.fetch("https:" + scriptUrl);
  const scriptText = await scriptResp.text();
  console.log("Script length:", scriptText.length);

  // Execute in current context
  new Function(scriptText)();
  console.log("Interpreter executed, VM global:", !!globalThis[data.bgChallenge.globalName]);

  // Create BotGuard client
  const bgClient = await BG.BotGuardClient.create({
    program: data.bgChallenge.program,
    globalName: data.bgChallenge.globalName,
    globalObj: globalThis,
  });
  console.log("BotGuard client created");

  // Snapshot
  const webPoSignalOutput = [];
  const botguardResponse = await bgClient.snapshot({ webPoSignalOutput });
  console.log("Snapshot OK, webPoSignalOutput[0]:", typeof webPoSignalOutput[0]);

  // Get integrity token
  const itResp = await globalThis.fetch(buildURL("GenerateIT"), {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(["O43z0dpjhgX20SCx4KAo", botguardResponse]),
  });
  const itData = await itResp.json();
  console.log("IntegrityToken:", !!itData[0], "TTL:", itData[1], "s");

  // Create minter
  const minter = await BG.WebPoMinter.create(
    { integrityToken: itData[0], estimatedTtlSecs: itData[1] },
    webPoSignalOutput,
  );
  console.log("WebPoMinter created!");

  // Mint session token
  const sessionToken = await minter.mintAsWebsafeString("CgtEUlRtb25pT2R5NCjA-7GSBjIKCgJVUxIEGgAgZQ%3D%3D");
  console.log("Session token:", sessionToken.substring(0, 50) + "...", "(" + sessionToken.length + " chars)");

  // Mint per-video token
  const videoToken = await minter.mintAsWebsafeString("dQw4w9WgXcQ");
  console.log("Video token:", videoToken.substring(0, 50) + "...", "(" + videoToken.length + " chars)");

  console.log("\n=== SUCCESS: Full BotGuard pipeline working! ===");
}

main().catch(e => {
  console.error("FATAL:", e.message);
  if (e.cause) console.error("Cause:", e.cause.message || e.cause);
  process.exit(1);
});
