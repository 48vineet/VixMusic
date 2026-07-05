import { NextRequest, NextResponse } from "next/server";
import { setSession } from "@/lib/auth/session";
import type { YTSession } from "@/lib/auth/session";

const CLIENT_ID =
  process.env.YOUTUBE_CLIENT_ID ??
  "861556708454-d6dlm3lh05idd8npek18k6be8ba3oc68.apps.googleusercontent.com";
const CLIENT_SECRET =
  process.env.YOUTUBE_CLIENT_SECRET ?? "SboVhoG9s0rNafixCSGGKXAT";

/**
 * POST /api/auth/poll
 * Body: { device_code: string }
 *
 * Polls Google's token endpoint once. Returns:
 *   { status: "pending" }                      — user hasn't approved yet
 *   { status: "ok", name, picture, email }     — success, cookie is set
 *   { status: "error", error: string }         — expired or denied
 */
export async function POST(request: NextRequest) {
  let device_code: string;
  try {
    const body = await request.json() as { device_code?: string };
    device_code = body.device_code ?? "";
  } catch {
    return NextResponse.json({ status: "error", error: "Invalid request body" }, { status: 400 });
  }

  if (!device_code) {
    return NextResponse.json({ status: "error", error: "device_code is required" }, { status: 400 });
  }

  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        device_code,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      }),
    });

    const data = await res.json() as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
    };

    if (data.error === "authorization_pending" || data.error === "slow_down") {
      return NextResponse.json({ status: "pending" });
    }

    if (data.error) {
      return NextResponse.json({ status: "error", error: data.error });
    }

    if (!data.access_token || !data.refresh_token) {
      return NextResponse.json({ status: "error", error: "No tokens returned" });
    }

    // Fetch user info with the access token
    const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${data.access_token}` },
    });
    if (!userRes.ok) {
      console.error(`[Auth/Poll] userinfo ${userRes.status}:`, await userRes.text());
    }
    const user = await userRes.json() as { name?: string; picture?: string; email?: string; error?: unknown };
    if (user.error) {
      console.error("[Auth/Poll] userinfo error:", user.error);
    }
    console.log(`[Auth/Poll] userinfo: name=${user.name} email=${user.email} picture=${user.picture ? "yes" : "no"}`);

    const session: YTSession = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
      name: user.name ?? "YouTube User",
      picture: user.picture ?? "",
      email: user.email ?? "",
    };

    await setSession(session);

    console.log(`[Auth/Poll] Login OK: ${session.name} (${session.email})`);
    return NextResponse.json({ status: "ok", name: session.name, picture: session.picture, email: session.email });
  } catch (err) {
    console.error("[Auth/Poll] threw:", err);
    return NextResponse.json({ status: "error", error: "Internal error" }, { status: 500 });
  }
}
