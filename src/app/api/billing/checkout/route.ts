import { NextResponse, type NextRequest } from "next/server";
import { billingReady, checkoutUrl, openSession, SESSION_COOKIE } from "@/paywall/server";

/** GET: send the signed-in account to Stripe Checkout for the subscription. */
export async function GET(req: NextRequest) {
  const user = openSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!user || !billingReady()) return NextResponse.redirect(new URL("/connect", req.url));
  try {
    return NextResponse.redirect(await checkoutUrl(user), 303);
  } catch (e) {
    console.error(e);
    return NextResponse.redirect(new URL("/connect?error=billing", req.url));
  }
}
