/**
 * PoToken Minter — In-process BotGuard token generation
 *
 * Ported from Brainicism/bgutil-ytdlp-pot-provider's session_manager.ts.
 * Uses JSDOM + bgutils-js to run YouTube's BotGuard VM and mint poTokens,
 * all within the Next.js server process (no sidecar/Docker needed).
 *
 * Usage:
 *   const minter = PoTokenMinter.getInstance();
 *   const { poToken, visitorData } = await minter.getSessionToken();
 *   const playerToken = await minter.getPlayerToken(videoId);
 */

import {
  BG,
  type BgConfig,
  type DescrambledChallenge,
  type WebPoSignalOutput,
  buildURL,
  getHeaders,
} from "bgutils-js";
import { JSDOM } from "jsdom";
import { Innertube } from "youtubei.js";

// ── Types ────────────────────────────────────────────────────────────────────

interface CachedToken {
  poToken: string;
  contentBinding: string;
  expiresAt: number; // ms timestamp
}

interface TokenMinterState {
  expiry: Date;
  integrityToken: string;
  minter: InstanceType<typeof BG.WebPoMinter>;
}

// ── Constants ────────────────────────────────────────────────────────────────

const REQUEST_KEY = "O43z0dpjhgX20SCx4KAo";
const TOKEN_TTL_HOURS = 6;
const PLAYER_TOKEN_CACHE_MAX = 200;

// ── Singleton ────────────────────────────────────────────────────────────────

export class PoTokenMinter {
  private static instance: PoTokenMinter | null = null;
  private static domInitialized = false;

  private tokenMinter: TokenMinterState | null = null;
  private sessionTokenCache: CachedToken | null = null;
  private playerTokenCache = new Map<string, CachedToken>();
  private visitorData: string | null = null;
  private initPromise: Promise<void> | null = null;

  // Stats for observability
  public stats = {
    sessionTokenMints: 0,
    playerTokenMints: 0,
    cacheHits: 0,
    errors: 0,
    lastMintAt: 0,
    lastErrorAt: 0,
    lastError: "",
  };

  private constructor() {}

  static getInstance(): PoTokenMinter {
    if (!PoTokenMinter.instance) {
      PoTokenMinter.instance = new PoTokenMinter();
    }
    return PoTokenMinter.instance;
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /**
   * Get a session/GVS token (bound to visitorData).
   * Used on stream URLs as `?pot=<token>` and in player requests.
   */
  async getSessionToken(): Promise<{ poToken: string; visitorData: string } | null> {
    try {
      // Check cache
      if (this.sessionTokenCache && Date.now() < this.sessionTokenCache.expiresAt) {
        this.stats.cacheHits++;
        return {
          poToken: this.sessionTokenCache.poToken,
          visitorData: this.sessionTokenCache.contentBinding,
        };
      }

      await this.ensureReady();
      const result = await this.mintToken(this.visitorData!);
      this.sessionTokenCache = result;
      this.stats.sessionTokenMints++;
      this.stats.lastMintAt = Date.now();

      return {
        poToken: result.poToken,
        visitorData: result.contentBinding,
      };
    } catch (error) {
      this.recordError(error);
      return null;
    }
  }

  /**
   * Get a per-video player token (bound to videoId).
   * Used in the player request body as serviceIntegrityDimensions.poToken.
   */
  async getPlayerToken(videoId: string): Promise<string | null> {
    try {
      // Check cache
      const cached = this.playerTokenCache.get(videoId);
      if (cached && Date.now() < cached.expiresAt) {
        this.stats.cacheHits++;
        return cached.poToken;
      }

      await this.ensureReady();
      const result = await this.mintToken(videoId);

      // LRU eviction
      if (this.playerTokenCache.size >= PLAYER_TOKEN_CACHE_MAX) {
        const oldest = this.playerTokenCache.keys().next().value;
        if (oldest) this.playerTokenCache.delete(oldest);
      }
      this.playerTokenCache.set(videoId, result);
      this.stats.playerTokenMints++;
      this.stats.lastMintAt = Date.now();

      return result.poToken;
    } catch (error) {
      this.recordError(error);
      return null;
    }
  }

  /**
   * Get both tokens needed for a WEB_REMIX player request.
   */
  async getTokensForPlayer(videoId: string): Promise<{
    playerPoToken: string;
    streamPoToken: string;
    visitorData: string;
  } | null> {
    const session = await this.getSessionToken();
    if (!session) return null;

    const playerToken = await this.getPlayerToken(videoId);
    if (!playerToken) return null;

    return {
      playerPoToken: playerToken,
      streamPoToken: session.poToken,
      visitorData: session.visitorData,
    };
  }

  /** Invalidate all caches and force re-initialization on next use. */
  invalidate(): void {
    this.tokenMinter = null;
    this.sessionTokenCache = null;
    this.playerTokenCache.clear();
    this.visitorData = null;
    this.initPromise = null;
  }

  /** Check if the minter is initialized and healthy. */
  get isReady(): boolean {
    return this.tokenMinter !== null && new Date() < this.tokenMinter.expiry;
  }

  // ── Internal ───────────────────────────────────────────────────────────────

  private async ensureReady(): Promise<void> {
    if (this.isReady && this.visitorData) return;

    if (!this.initPromise) {
      this.initPromise = this.initialize();
    }
    await this.initPromise;
    this.initPromise = null;
  }

  private async initialize(): Promise<void> {
    this.initializeDom();

    // Get visitorData via youtubei.js
    if (!this.visitorData) {
      const innertube = await Innertube.create({ retrieve_player: false });
      this.visitorData = innertube.session.context.client.visitorData ?? null;
      if (!this.visitorData) {
        throw new Error("Failed to obtain visitorData from YouTube");
      }
    }

    // Create the minter (fetches BG challenge, executes VM, gets integrity token)
    if (!this.tokenMinter || new Date() >= this.tokenMinter.expiry) {
      this.tokenMinter = await this.createMinter();
    }
  }

  private initializeDom(): void {
    if (PoTokenMinter.domInitialized) return;

    const dom = new JSDOM(
      '<!DOCTYPE html><html lang="en"><head><title></title></head><body></body></html>',
      {
        url: "https://www.youtube.com/",
        referrer: "https://www.youtube.com/",
      } as ConstructorParameters<typeof JSDOM>[1],
    );

    Object.assign(globalThis, {
      window: dom.window,
      document: dom.window.document,
      location: dom.window.location,
      origin: dom.window.origin,
    });

    if (!Reflect.has(globalThis, "navigator")) {
      Object.defineProperty(globalThis, "navigator", {
        value: dom.window.navigator,
      });
    }

    PoTokenMinter.domInitialized = true;
  }

  private async createMinter(): Promise<TokenMinterState> {
    const bgConfig: BgConfig = {
      fetch: globalThis.fetch,
      globalObj: globalThis,
      identifier: this.visitorData!,
      requestKey: REQUEST_KEY,
    };

    // 1. Get the BotGuard challenge from YouTube's attestation endpoint
    const challenge = await this.fetchChallenge(bgConfig);

    // 2. Execute the BotGuard interpreter script
    const interpreterScript =
      challenge.interpreterJavascript.privateDoNotAccessOrElseSafeScriptWrappedValue;
    if (!interpreterScript) {
      throw new Error("No BotGuard interpreter script in challenge response");
    }

    new Function(interpreterScript)();

    // 3. Create the BotGuard client and take a snapshot
    const bgClient = await BG.BotGuardClient.create({
      program: challenge.program,
      globalName: challenge.globalName,
      globalObj: bgConfig.globalObj,
    });

    const webPoSignalOutput: WebPoSignalOutput = [];
    const botguardResponse = await bgClient.snapshot({ webPoSignalOutput });

    // 4. Exchange the snapshot for an integrity token
    const integrityTokenResp = await globalThis.fetch(buildURL("GenerateIT"), {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify([REQUEST_KEY, botguardResponse]),
    });

    const [integrityToken, estimatedTtlSecs] =
      (await integrityTokenResp.json()) as [string, number, number, string];

    if (!integrityToken) {
      throw new Error("Empty integrity token from GenerateIT");
    }

    // 5. Create the WebPoMinter from the integrity token + signal output
    const minter = await BG.WebPoMinter.create(
      { integrityToken, estimatedTtlSecs },
      webPoSignalOutput,
    );

    console.log(
      `[PoToken] Minter created, expires in ${Math.round(estimatedTtlSecs / 60)}min`,
    );

    return {
      expiry: new Date(Date.now() + estimatedTtlSecs * 1000),
      integrityToken,
      minter,
    };
  }

  private async fetchChallenge(bgConfig: BgConfig): Promise<DescrambledChallenge> {
    // Use YouTube's /att/get endpoint (same as the provider does)
    // Note: this endpoint requires Content-Type: application/json (NOT json+protobuf)
    const response = await bgConfig.fetch(
      "https://www.youtube.com/youtubei/v1/att/get?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "WEB",
              clientVersion: "2.20250312.04.00",
            },
          },
          engagementType: "ENGAGEMENT_TYPE_UNBOUND",
        }),
      },
    );

    const attestation = (await response.json()) as {
      bgChallenge?: {
        interpreterUrl: {
          privateDoNotAccessOrElseTrustedResourceUrlWrappedValue: string;
        };
        interpreterHash: string;
        program: string;
        globalName: string;
      };
    };

    if (!attestation?.bgChallenge) {
      throw new Error("No bgChallenge in /att/get response");
    }

    const { program, globalName, interpreterHash, interpreterUrl } =
      attestation.bgChallenge;
    const scriptUrl = interpreterUrl.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue;

    // Fetch the interpreter JS
    const scriptResp = await bgConfig.fetch(`https:${scriptUrl}`);
    const interpreterJS = await scriptResp.text();

    return {
      program,
      globalName,
      interpreterHash,
      interpreterJavascript: {
        privateDoNotAccessOrElseSafeScriptWrappedValue: interpreterJS,
        privateDoNotAccessOrElseTrustedResourceUrlWrappedValue: scriptUrl,
      },
    };
  }

  private async mintToken(contentBinding: string): Promise<CachedToken> {
    if (!this.tokenMinter) {
      throw new Error("Minter not initialized");
    }

    const poToken = await this.tokenMinter.minter.mintAsWebsafeString(contentBinding);
    if (!poToken) {
      throw new Error(`Empty poToken for ${contentBinding}`);
    }

    return {
      poToken,
      contentBinding,
      expiresAt: Date.now() + TOKEN_TTL_HOURS * 60 * 60 * 1000,
    };
  }

  private recordError(error: unknown): void {
    this.stats.errors++;
    this.stats.lastErrorAt = Date.now();
    this.stats.lastError = error instanceof Error ? error.message : String(error);
    console.error("[PoToken] Error:", this.stats.lastError);
  }
}
