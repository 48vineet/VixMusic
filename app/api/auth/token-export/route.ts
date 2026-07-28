import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";

/**
 * GET /api/auth/token-export
 *
 * Temporarily exposes the refresh_token so it can be set as YOUTUBE_SERVER_TOKEN
 * in Vercel environment variables for server-side authenticated playback.
 * REMOVE THIS ROUTE after copying the token to Vercel.
 */
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Not logged in. Sign in first via the app." }, { status: 401 });
  }
  return NextResponse.json({
    message: "Copy the refreshToken below and add it as YOUTUBE_SERVER_TOKEN in your Vercel project settings.",
    vercelSettingsUrl: "https://vercel.com/48vineets-projects/archivetune-web/settings/environment-variables",
    refreshToken: session.refreshToken,
    name: session.name,
    email: session.email,
  });
}
