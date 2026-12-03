import { NextResponse, type NextRequest } from "next/server";
import { openSession, revokeOAuthKeys, SESSION_COOKIE } from "@/paywall/server";

/** POST (form on /profile): disconnect every app signed in through MCP OAuth. The manual key keeps working. */
export async function POST(req: NextRequest) {
  const from = req.headers.get("origin");
  if (from && from !== req.nextUrl.origin) return new NextResponse("Bad origin.", { status: 403 });
  const user = openSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (user) await revokeOAuthKeys(user.id);
  return NextResponse.redirect(new URL("/profile", req.url), 303);
}
