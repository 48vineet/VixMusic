/**
 * PoToken Minter — In-process BotGuard token generation
 *
 * Ported from Brainicism/bgutil-ytdlp-pot-provider's session_manager.ts.
 * Uses bgutils-js to run YouTube's BotGuard VM and mint poTokens,
 * all within the Next.js server process (no sidecar/Docker needed).
 *
 * jsdom has been replaced with a minimal inline DOM stub so this file has
 * zero native/ESM-only dependencies and works in Vercel's Turbopack runtime.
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
  async getSessionToken(
    visitorData?: string,
  ): Promise<{ poToken: string; visitorData: string } | null> {
    try {
      const binding = visitorData ?? this.visitorData;
      if (!binding) return null;

      // Check cache
      if (
        this.sessionTokenCache &&
        Date.now() < this.sessionTokenCache.expiresAt &&
        this.sessionTokenCache.contentBinding === binding
      ) {
        this.stats.cacheHits++;
        return {
          poToken: this.sessionTokenCache.poToken,
          visitorData: this.sessionTokenCache.contentBinding,
        };
      }

      await this.ensureReady();
      const result = await this.mintToken(binding);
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
  async getTokensForPlayer(
    videoId: string,
    visitorData?: string,
  ): Promise<{
    playerPoToken: string;
    streamPoToken: string;
    visitorData: string;
  } | null> {
    const session = await this.getSessionToken(visitorData);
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
      this.initPromise = this.initialize().finally(() => {
        // Always clear so the next call retries rather than re-awaiting a stale rejection
        this.initPromise = null;
      });
    }
    await this.initPromise;
  }

  private async initialize(): Promise<void> {
    this.initializeDom();

    // Get visitorData via a plain YouTube browse request — no youtubei.js dependency
    // (youtubei.js itself needs DOM globals that may not be available on the server)
    if (!this.visitorData) {
      const vd = await this.fetchVisitorData();
      if (!vd) throw new Error("Failed to obtain visitorData from YouTube");
      this.visitorData = vd;
    }

    // Create the minter (fetches BG challenge, executes VM, gets integrity token)
    if (!this.tokenMinter || new Date() >= this.tokenMinter.expiry) {
      this.tokenMinter = await this.createMinter();
    }
  }

  private async fetchVisitorData(): Promise<string | null> {
    try {
      const res = await fetch(
        "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0",
          },
          body: JSON.stringify({
            context: {
              client: {
                clientName: "WEB_REMIX",
                clientVersion: "1.20260213.01.00",
                gl: "US",
                hl: "en",
              },
            },
            browseId: "FEmusic_home",
          }),
          signal: AbortSignal.timeout(8000),
        },
      );
      const data = await res.json();
      return (data?.responseContext?.visitorData as string | undefined) ?? null;
    } catch {
      return null;
    }
  }

  private initializeDom(): void {
    if (PoTokenMinter.domInitialized) return;

    // Minimal DOM stub — bgutils-js only needs window/document/location/navigator
    // globals to exist so YouTube's BotGuard interpreter script can run.
    // We do NOT need a real HTML parser, CSS engine, or layout system.
    // This replaces jsdom which has ESM-only transitive deps that break Turbopack.
    const locationStub = {
      href: "https://www.youtube.com/",
      origin: "https://www.youtube.com",
      protocol: "https:",
      host: "www.youtube.com",
      hostname: "www.youtube.com",
      pathname: "/",
      search: "",
      hash: "",
      port: "",
      assign: () => {},
      replace: () => {},
      reload: () => {},
      toString: () => "https://www.youtube.com/",
    };

    const documentStub = {
      createElement: (tag: string) => ({
        tagName: tag.toUpperCase(),
        style: {},
        setAttribute: () => {},
        getAttribute: () => null,
        appendChild: () => {},
        removeChild: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
      createTextNode: (text: string) => ({ nodeValue: text }),
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      removeEventListener: () => {},
      cookie: "",
      referrer: "https://www.youtube.com/",
      title: "",
      body: { appendChild: () => {}, removeChild: () => {} },
      head: { appendChild: () => {}, removeChild: () => {} },
    };

    const windowStub = {
      location: locationStub,
      document: documentStub,
      navigator: {
        userAgent: "Mozilla/5.0",
        language: "en-US",
        languages: ["en-US"],
      },
      origin: "https://www.youtube.com",
      self: undefined as unknown,
      addEventListener: () => {},
      removeEventListener: () => {},
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      fetch: globalThis.fetch,
      Promise,
      Math,
      JSON,
      crypto: globalThis.crypto,
      performance: globalThis.performance,
      Object,
      Array,
      Function,
      atob:
        globalThis.atob ??
        ((s: string) => Buffer.from(s, "base64").toString("binary")),
      btoa:
        globalThis.btoa ??
        ((s: string) => Buffer.from(s, "binary").toString("base64")),
    };
    windowStub.self = windowStub;

    if (!Reflect.has(globalThis, "window")) {
      Object.defineProperty(globalThis, "window", {
        value: windowStub,
        writable: true,
        configurable: true,
      });
    }
    if (!Reflect.has(globalThis, "document")) {
      Object.defineProperty(globalThis, "document", {
        value: documentStub,
        writable: true,
        configurable: true,
      });
    }
    if (!Reflect.has(globalThis, "location")) {
      Object.defineProperty(globalThis, "location", {
        value: locationStub,
        writable: true,
        configurable: true,
      });
    }
    if (!Reflect.has(globalThis, "origin")) {
      Object.defineProperty(globalThis, "origin", {
        value: "https://www.youtube.com",
        writable: true,
        configurable: true,
      });
    }
    if (!Reflect.has(globalThis, "navigator")) {
      Object.defineProperty(globalThis, "navigator", {
        value: {
          userAgent: "Mozilla/5.0",
          language: "en-US",
          languages: ["en-US"],
        },
        writable: true,
        configurable: true,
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
      challenge.interpreterJavascript
        .privateDoNotAccessOrElseSafeScriptWrappedValue;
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

  private async fetchChallenge(
    bgConfig: BgConfig,
  ): Promise<DescrambledChallenge> {
    // Use YouTube's /att/get endpoint (same as the provider does)
    // Note: this endpoint requires Content-Type: application/json (NOT json+protobuf)
    const response = await bgConfig.fetch(
      "https://www.youtube.com/youtubei/v1/att/get?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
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
    const scriptUrl =
      interpreterUrl.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue;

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

    const poToken =
      await this.tokenMinter.minter.mintAsWebsafeString(contentBinding);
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
    this.stats.lastError =
      error instanceof Error ? error.message : String(error);
    console.error("[PoToken] Error:", this.stats.lastError);
  }
}
