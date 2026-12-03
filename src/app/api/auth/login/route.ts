import { NextResponse, type NextRequest } from "next/server";
import { accountsReady, authorizeUrl, cookieOptions, NEXT_COOKIE, PKCE_COOKIE, pkce, PROVIDERS, safeNext, type Provider } from "@/paywall/server";

/** Start sign-in: GET /api/auth/login?provider=github|google[&next=/path] → Supabase Auth → /api/auth/callback → next (default /profile). */
export async function GET(req: NextRequest) {
  const provider = req.nextUrl.searchParams.get("provider") as Provider;
  if (!accountsReady() || !PROVIDERS.includes(provider)) return NextResponse.redirect(new URL("/profile?error=signin", req.url));
  const { verifier, challenge } = pkce();
  const res = NextResponse.redirect(authorizeUrl(provider, new URL("/api/auth/callback", req.url).toString(), challenge));
  res.cookies.set(PKCE_COOKIE, verifier, cookieOptions(600));
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  if (next) res.cookies.set(NEXT_COOKIE, next, cookieOptions(600));
  else res.cookies.delete(NEXT_COOKIE);
  return res;
}
