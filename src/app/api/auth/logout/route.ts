import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/paywall/server";

/** POST only (a form on /profile), same origin: another site cannot sign the user out with a link. */
export async function POST(req: NextRequest) {
  const from = req.headers.get("origin");
  if (from && from !== req.nextUrl.origin) return new NextResponse("Bad origin.", { status: 403 });
  const res = NextResponse.redirect(new URL("/profile", req.url), 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
