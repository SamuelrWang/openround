import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions, exchangeCode, NEXT_COOKIE, PKCE_COOKIE, safeNext, sealSession, SESSION_COOKIE, SESSION_MAX_AGE, upsertAccount } from "@/paywall/server";

/** OAuth return: trade the code for the user, make sure the account exists, set our session cookie. */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const verifier = req.cookies.get(PKCE_COOKIE)?.value;
  const fail = NextResponse.redirect(new URL("/profile?error=signin", req.url));
  if (!code || !verifier) return fail;
  try {
    const user = await exchangeCode(code, verifier);
    await upsertAccount(user.id, user.email);
    const res = NextResponse.redirect(new URL(safeNext(req.cookies.get(NEXT_COOKIE)?.value) ?? "/profile", req.url));
    res.cookies.delete(NEXT_COOKIE);
    res.cookies.set(SESSION_COOKIE, sealSession(user), cookieOptions(SESSION_MAX_AGE));
    res.cookies.delete(PKCE_COOKIE);
    return res;
  } catch (e) {
    console.error(e);
    return fail;
  }
}
