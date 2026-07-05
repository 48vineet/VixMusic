import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";

/**
 * GET /api/auth/me
 *
 * Returns the logged-in user's public info (name, picture, email), or null.
 * Safe to call from client components — never exposes the raw token.
 */
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ user: null });
  }
  return NextResponse.json({
    user: {
      name: session.name,
      picture: session.picture,
      email: session.email,
    },
  });
}
