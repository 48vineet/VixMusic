/**
 * Session management for YouTube OAuth.
 *
 * Tokens are AES-GCM encrypted with AUTH_SECRET and stored in an
 * HttpOnly; SameSite=Lax cookie so the browser never sees the raw token.
 */

import { cookies } from "next/headers";

// ── Constants ────────────────────────────────────────────────────────────────

export const SESSION_COOKIE = "at_session";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // 180 days

// ── Types ────────────────────────────────────────────────────────────────────

export interface YTSession {
  accessToken: string;
  refreshToken: string;
  /** Unix ms when the access token expires */
  expiresAt: number;
  /** Google user info */
  name: string;
  picture: string;
  email: string;
  /** visitorData token needed for authenticated InnerTube requests */
  visitorData?: string;
}

// ── Encryption helpers (Web Crypto — available in Node 18+ and Edge) ─────────

function getSecret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET env var is not set");
  return s;
}

async function deriveKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const raw = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: enc.encode("archivetune-salt"), iterations: 100_000, hash: "SHA-256" },
    raw,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function encrypt(payload: string): Promise<string> {
  const key = await deriveKey(getSecret());
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = new TextEncoder();
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(payload));
  // iv (12 bytes) + ciphertext — base64url encoded
  // Use Buffer.from instead of btoa(String.fromCharCode(...spread)) to avoid
  // call-stack overflow when the payload is large (spread hits V8 arg limit)
  const combined = new Uint8Array(12 + ciphertext.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(ciphertext), 12);
  return Buffer.from(combined).toString("base64")
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function decrypt(token: string): Promise<string> {
  const key = await deriveKey(getSecret());
  // Restore standard base64 from base64url
  const b64 = token.replace(/-/g, "+").replace(/_/g, "/");
  const buf = Buffer.from(b64, "base64");
  const iv = buf.subarray(0, 12);
  const ciphertext = buf.subarray(12);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
  return new TextDecoder().decode(plain);
}

// ── Public API ───────────────────────────────────────────────────────────────

/** Read + decrypt the session from the request cookie. Returns null if absent or invalid. */
export async function getSession(): Promise<YTSession | null> {
  try {
    const jar = await cookies();
    const raw = jar.get(SESSION_COOKIE)?.value;
    if (!raw) return null;
    const json = await decrypt(raw);
    return JSON.parse(json) as YTSession;
  } catch {
    return null;
  }
}

/** Encrypt + write the session cookie. Call from Route Handlers only. */
export async function setSession(session: YTSession): Promise<void> {
  const jar = await cookies();
  const encrypted = await encrypt(JSON.stringify(session));
  jar.set(SESSION_COOKIE, encrypted, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  });
}

/** Delete the session cookie. */
export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { maxAge: 0, path: "/" });
}

/**
 * Return a valid access token, refreshing it if it has expired.
 * Returns null if the user is not logged in.
 */
export async function getAccessToken(): Promise<string | null> {
  const session = await getSession();
  if (!session) return null;
  // If token expires in less than 60 seconds, refresh it
  if (Date.now() < session.expiresAt - 60_000) return session.accessToken;
  return refreshAccessToken(session);
}

async function refreshAccessToken(session: YTSession): Promise<string | null> {
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.YOUTUBE_CLIENT_ID ?? "861556708454-d6dlm3lh05idd8npek18k6be8ba3oc68.apps.googleusercontent.com",
        client_secret: process.env.YOUTUBE_CLIENT_SECRET ?? "SboVhoG9s0rNafixCSGGKXAT",
        grant_type: "refresh_token",
        refresh_token: session.refreshToken,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json() as { access_token: string; expires_in: number };
    const updated: YTSession = {
      ...session,
      accessToken: data.access_token,
      expiresAt: Date.now() + data.expires_in * 1000,
    };
    await setSession(updated);
    return updated.accessToken;
  } catch {
    return null;
  }
}
