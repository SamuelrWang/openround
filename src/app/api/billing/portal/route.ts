import { NextResponse, type NextRequest } from "next/server";
import { billingReady, openSession, portalUrl, SESSION_COOKIE } from "@/paywall/server";

/** GET: Stripe's billing portal (cancel, card, invoices) for the signed-in subscriber. */
export async function GET(req: NextRequest) {
  const user = openSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!user || !billingReady()) return NextResponse.redirect(new URL("/connect", req.url));
  try {
    const url = await portalUrl(user.id);
    return NextResponse.redirect(url ?? new URL("/connect", req.url), 303);
  } catch (e) {
    console.error(e);
    return NextResponse.redirect(new URL("/connect?error=billing", req.url));
  }
}
