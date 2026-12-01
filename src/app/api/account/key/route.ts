import { NextResponse, type NextRequest } from "next/server";
import { createKey, openSession, SESSION_COOKIE } from "@/paywall/server";

/** POST: a new MCP key for the signed-in account (replaces the old one). The plain key is in this answer only. */
export async function POST(req: NextRequest) {
  const user = openSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  // Same-origin only: a key is a credential.
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: "Bad origin." }, { status: 403 });
  const k = await createKey(user.id);
  return NextResponse.json({ key: k.key, prefix: k.prefix }, { headers: { "Cache-Control": "no-store" } });
}
