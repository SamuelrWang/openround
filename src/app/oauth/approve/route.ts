import { NextResponse, type NextRequest } from "next/server";
import { checkAuthorize, issueCode, requestOrigin, withParams } from "@/paywall/oauth";
import { openSession, SESSION_COOKIE } from "@/paywall/server";

/** The consent form's POST (Allow on /oauth/authorize): same-origin, signed in, request re-checked → code to the app. */
export async function POST(req: NextRequest) {
  const origin = requestOrigin(req.headers);
  const from = req.headers.get("origin");
  const site = req.headers.get("sec-fetch-site");
  if ((from && from !== origin && from !== req.nextUrl.origin) || (!from && site && site !== "same-origin")) return new NextResponse("Bad origin.", { status: 403 });
  const form = Object.fromEntries([...(await req.formData()).entries()].map(([k, v]) => [k, String(v)]));
  const back = new URL(`/oauth/authorize?${new URLSearchParams(form)}`, origin);
  const user = openSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.redirect(back, 303);
  const r = checkAuthorize(form, origin);
  if (!r.ok) return NextResponse.redirect(back, 303);
  return NextResponse.redirect(withParams(r.req.redirect_uri, { code: issueCode(user.id, r.req), state: r.req.state, iss: origin }), 303);
}
