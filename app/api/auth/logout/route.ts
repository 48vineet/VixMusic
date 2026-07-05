import { NextResponse } from "next/server";
import { clearSession } from "@/lib/auth/session";

/** POST /api/auth/logout — clears the session cookie */
export async function POST() {
  await clearSession();
  return NextResponse.json({ ok: true });
}
