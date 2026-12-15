/**
 * PoToken Generator for Next.js (Server-side)
 *
 * Uses bgutils-js to generate Proof-of-Origin tokens required by YouTube's
 * WEB_REMIX client for stream access.
 *
 * Two tiers:
 * 1. Cold-start tokens — instant, no BotGuard VM, work while sps=2
 * 2. Full BotGuard tokens — requires fetching+executing the BG interpreter
 *    script in Node's vm module (more robust, needed when sps=3)
 *
 * The Android app uses BotGuardTokenGenerator.kt (WebView-based).
 * This is the Node.js equivalent.
 */

import { BG } from "bgutils-js";
import * as vm from "node:vm";

// ── Constants ────────────────────────────────────────────────────────────────

const REQUEST_KEY = "O43z0dpjhgX20SCx4KAo";
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// ── Types ────────────────────────────────────────────────────────────────────

export interface PoTokenSession {
  visitorData: string;
  poToken: string;
  /** Timestamp (ms) when this session was created */
  createdAt: number;
  /** Estimated TTL in seconds */
  ttlSeconds: number;
}

// ── Cached Session ───────────────────────────────────────────────────────────

let cachedSession: PoTokenSession | null = null;
const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000; // refresh 5 min before expiry

// ── Visitor Data ─────────────────────────────────────────────────────────────

/**
 * Fetches a fresh visitorData string from YouTube.
 * This is required as the identifier for poToken generation.
 */
export async function fetchVisitorData(): Promise<string> {
  // Try the sw.js_data endpoint first (returns visitor data in header)
  try {
    const response = await fetch("https://www.youtube.com/sw.js_data", {
      headers: { "User-Agent": USER_AGENT },
    });
    const vd = response.headers.get("x-youtube-visitor-data");
    if (vd) return vd;
  } catch {
    // fall through
  }

  // Fallback: scrape from the YouTube Music page
  try {
    const response = await fetch("https://music.youtube.com/", {
      headers: {
        "User-Agent": USER_AGENT,
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    const html = await response.text();

    // Try VISITOR_DATA from ytcfg
    const match = html.match(/"VISITOR_DATA"\s*:\s*"([^"]+)"/);
    if (match?.[1]) return match[1];

    // Try visitorData from innertubeContext
    const match2 = html.match(/"visitorData"\s*:\s*"([^"]+)"/);
    if (match2?.[1]) return match2[1];
  } catch {
    // fall through
  }

  // Last resort: generate from embed page
  const response = await fetch(
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
    { headers: { "User-Agent": USER_AGENT } },
  );
  const html = await response.text();
  const match = html.match(/"visitorData"\s*:\s*"([^"]+)"/);
  if (match?.[1]) return match[1];

  throw new Error("Failed to obtain visitorData from YouTube");
}

// ── Cold-Start Token (Tier 1) ────────────────────────────────────────────────

/**
 * Generates a cold-start poToken using bgutils-js.
 * This works immediately without needing the BotGuard VM.
 * Valid while YouTube's StreamProtectionStatus is 2.
 */
export function generateColdStartPoToken(visitorData: string): string {
  return BG.PoToken.generateColdStartToken(visitorData);
}

// ── Full BotGuard Token (Tier 2) ─────────────────────────────────────────────

/**
 * Generates a full BotGuard-validated poToken.
 * This involves:
 * 1. Fetching the BotGuard challenge from YouTube's WAA API
 * 2. Fetching and executing the BotGuard interpreter script
 * 3. Running the challenge program in the VM
 * 4. Getting an integrity token
 * 5. Minting a poToken
 */
export async function generateFullPoToken(visitorData: string): Promise<string> {
  // 1. Fetch the challenge
  const bgConfig = {
    fetch: globalThis.fetch,
    globalObj: {} as Record<string, unknown>,
    identifier: visitorData,
    requestKey: REQUEST_KEY,
  };

  const challenge = await BG.Challenge.create(bgConfig);
  if (!challenge) {
    throw new Error("Failed to fetch BotGuard challenge");
  }

  // 2. Get the interpreter script
  let interpreterScript: string | null = null;

  // Try inline script first
  if (challenge.interpreterJavascript.privateDoNotAccessOrElseSafeScriptWrappedValue) {
    interpreterScript = challenge.interpreterJavascript.privateDoNotAccessOrElseSafeScriptWrappedValue;
  }
  // Otherwise fetch from URL
  else if (challenge.interpreterJavascript.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue) {
    const scriptUrl = challenge.interpreterJavascript.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue;
    const fullUrl = scriptUrl.startsWith("//") ? `https:${scriptUrl}` : scriptUrl;
    const scriptResponse = await fetch(fullUrl, {
      headers: { "User-Agent": USER_AGENT },
    });
    interpreterScript = await scriptResponse.text();
  }

  if (!interpreterScript) {
    throw new Error("No BotGuard interpreter script available");
  }

  // 3. Execute the interpreter in a Node.js VM sandbox
  const globalObj: Record<string, unknown> = {};

  // Create a minimal browser-like environment for BotGuard
  const sandbox = {
    ...globalObj,
    // BotGuard needs these globals
    document: {
      createElement: () => ({ style: {} }),
      getElementsByTagName: () => [],
      querySelector: () => null,
      body: { appendChild: () => {} },
    },
    window: undefined as unknown,
    navigator: {
      userAgent: USER_AGENT,
      language: "en-US",
      languages: ["en-US", "en"],
      platform: "Win32",
    },
    location: { href: "https://www.youtube.com", origin: "https://www.youtube.com" },
    TextEncoder,
    TextDecoder,
    Uint8Array,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Math,
    Date,
    JSON,
    Promise,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console: { log: () => {}, warn: () => {}, error: () => {} },
    atob: (s: string) => Buffer.from(s, "base64").toString("binary"),
    btoa: (s: string) => Buffer.from(s, "binary").toString("base64"),
    crypto: {
      getRandomValues: (arr: Uint8Array) => {
        for (let i = 0; i < arr.length; i++) {
          arr[i] = Math.floor(Math.random() * 256);
        }
        return arr;
      },
      subtle: {},
    },
    fetch: globalThis.fetch,
    URL,
    URLSearchParams,
    Request: globalThis.Request,
    Response: globalThis.Response,
    Headers: globalThis.Headers,
  };
  sandbox.window = sandbox;

  try {
    const context = vm.createContext(sandbox);
    vm.runInContext(interpreterScript, context, { timeout: 10000 });

    // The VM should now have the BotGuard global set
    const vmGlobal = sandbox as Record<string, unknown>;

    // 4. Generate the poToken using bgutils-js
    const result = await BG.PoToken.generate({
      program: challenge.program,
      globalName: challenge.globalName,
      bgConfig: {
        ...bgConfig,
        globalObj: vmGlobal,
      },
    });

    return result.poToken;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    throw new Error(`BotGuard VM execution failed: ${msg}`);
  }
}

// ── Session Management ───────────────────────────────────────────────────────

/**
 * Gets or creates a valid poToken session.
 * Uses caching to avoid regenerating tokens on every request.
 * Falls back from full token to cold-start token on failure.
 */
export async function getPoTokenSession(
  visitorDataOverride?: string,
): Promise<PoTokenSession> {
  // Return cached session if still valid
  if (cachedSession) {
    const age = Date.now() - cachedSession.createdAt;
    const ttlMs = cachedSession.ttlSeconds * 1000;
    if (
      age < ttlMs - TOKEN_REFRESH_BUFFER_MS &&
      (!visitorDataOverride || cachedSession.visitorData === visitorDataOverride)
    ) {
      return cachedSession;
    }
  }

  // Generate new session
  const visitorData = visitorDataOverride ?? (await fetchVisitorData());

  let poToken: string;
  let ttlSeconds = 3600; // 1 hour default for cold-start

  try {
    // Try full BotGuard token first
    poToken = await generateFullPoToken(visitorData);
    ttlSeconds = 21600; // ~6 hours for full tokens
    console.log("[PoToken] Generated full BotGuard token");
  } catch (fullError) {
    console.warn("[PoToken] Full BotGuard failed, using cold-start token:", 
      fullError instanceof Error ? fullError.message : fullError);
    // Fall back to cold-start token
    poToken = generateColdStartPoToken(visitorData);
    console.log("[PoToken] Generated cold-start token");
  }

  cachedSession = {
    visitorData,
    poToken,
    createdAt: Date.now(),
    ttlSeconds,
  };

  return cachedSession;
}

/**
 * Mint a per-video poToken.
 * For WEB_REMIX, the player request needs a poToken bound to the video ID.
 */
export async function mintVideoPoToken(
  videoId: string,
  visitorData?: string,
): Promise<{
  playerPoToken: string;
  streamPoToken: string;
  visitorData: string;
}> {
  const session = await getPoTokenSession(visitorData);

  // For cold-start tokens, both player and stream use the same token.
  // When full BotGuard is working, videoId will be used for per-video minting.
  return {
    playerPoToken: session.poToken,
    streamPoToken: session.poToken,
    visitorData: session.visitorData,
  };
}

/**
 * Invalidate the cached session (e.g., after auth state change).
 */
export function invalidateSession(): void {
  cachedSession = null;
}
