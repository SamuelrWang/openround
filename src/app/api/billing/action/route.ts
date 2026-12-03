import { NextResponse, type NextRequest } from "next/server";
import { billingReady, cardSetup, openSession, refreshSubscription, SESSION_COOKIE, setCancelAtPeriodEnd, startSubscription, applyCard } from "@/paywall/server";


type Action = "subscribe" | "cancel" | "resume" | "card-setup" | "card-use" | "refresh";

/**
 * The billing page's actions (JSON POST, same origin, signed in): subscribe → client secret for the Payment
 * Element; cancel / resume at period end; card-setup → SetupIntent secret; card-use → make the new card default
 * and retry unpaid invoices; refresh → pull the subscription from Stripe now.
 */
export async function POST(req: NextRequest) {
  const from = req.headers.get("origin");
  if (from && from !== req.nextUrl.origin) return NextResponse.json({ error: "Bad origin." }, { status: 403 });
  const user = openSession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!billingReady()) return NextResponse.json({ error: "Billing is not open yet." }, { status: 503 });
  const body = (await req.json().catch(() => ({}))) as { action?: Action; setupIntent?: string };
  const no = { headers: { "Cache-Control": "no-store" } };
  try {
    switch (body.action) {
      case "subscribe":
        return NextResponse.json(await startSubscription(user), no);
      case "cancel":
      case "resume":
        await setCancelAtPeriodEnd(user.id, body.action === "cancel");
        return NextResponse.json({ ok: true }, no);
      case "card-setup":
        return NextResponse.json({ clientSecret: await cardSetup(user) }, no);
      case "card-use":
        if (!body.setupIntent) return NextResponse.json({ error: "Missing setupIntent." }, { status: 400 });
        await applyCard(user.id, body.setupIntent);
        return NextResponse.json({ ok: true }, no);
      case "refresh":
        await refreshSubscription(user.id);
        return NextResponse.json({ ok: true }, no);
      default:
        return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    }
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Billing failed. Try again." }, { status: 502 });
  }
}
