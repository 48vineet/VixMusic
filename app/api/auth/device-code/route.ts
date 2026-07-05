import { NextResponse } from "next/server";

const CLIENT_ID =
  process.env.YOUTUBE_CLIENT_ID ??
  "861556708454-d6dlm3lh05idd8npek18k6be8ba3oc68.apps.googleusercontent.com";

// youtube scope for music access + profile/email for user info display
const SCOPE = [
  "https://www.googleapis.com/auth/youtube",
  "https://www.googleapis.com/auth/userinfo.profile",
  "https://www.googleapis.com/auth/userinfo.email",
].join(" ");

/**
 * POST /api/auth/device-code
 *
 * Starts the OAuth device flow. Returns:
 *   { device_code, user_code, verification_url, expires_in, interval }
 *
 * The client shows user_code + verification_url to the user, then polls
 * /api/auth/poll with the device_code until it succeeds.
 */
export async function POST() {
  try {
    const res = await fetch("https://oauth2.googleapis.com/device/code", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: CLIENT_ID, scope: SCOPE }),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("[Auth/DeviceCode] Google error:", err);
      return NextResponse.json({ error: "Failed to start device flow" }, { status: 502 });
    }

    const data = await res.json() as {
      device_code: string;
      user_code: string;
      verification_url: string;
      expires_in: number;
      interval: number;
    };

    return NextResponse.json({
      device_code: data.device_code,
      user_code: data.user_code,
      verification_url: data.verification_url,
      expires_in: data.expires_in,
      interval: data.interval,
    });
  } catch (err) {
    console.error("[Auth/DeviceCode] threw:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
