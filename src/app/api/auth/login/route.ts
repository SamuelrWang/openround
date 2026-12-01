import { NextResponse, type NextRequest } from "next/server";
import { accountsReady, authorizeUrl, cookieOptions, PKCE_COOKIE, pkce, PROVIDERS, type Provider } from "@/paywall/server";

/** Start sign-in: GET /api/auth/login?provider=github|google → Supabase Auth → /api/auth/callback. */
export async function GET(req: NextRequest) {
  const provider = req.nextUrl.searchParams.get("provider") as Provider;
  if (!accountsReady() || !PROVIDERS.includes(provider)) return NextResponse.redirect(new URL("/connect?error=signin", req.url));
  const { verifier, challenge } = pkce();
  const res = NextResponse.redirect(authorizeUrl(provider, new URL("/api/auth/callback", req.url).toString(), challenge));
  res.cookies.set(PKCE_COOKIE, verifier, cookieOptions(600));
  return res;
}
