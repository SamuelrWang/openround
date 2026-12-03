import { mirrorById, verifyStripe } from "@/paywall/server";

/**
 * Stripe webhook (customer.subscription.created / updated / deleted). The event body can be stale (Stripe retries
 * old deliveries with a fresh signature), so it only names the subscription: the current state is fetched from
 * Stripe and mirrored onto the account (Pro while active, trialing or past_due).
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyStripe(raw, req.headers.get("stripe-signature"))) return new Response("Bad signature", { status: 400 });
  const event = JSON.parse(raw) as { type: string; data: { object: { id?: string; object?: string } } };
  try {
    if (event.type.startsWith("customer.subscription.") && event.data.object.id) await mirrorById(event.data.object.id);
  } catch (e) {
    console.error(e);
    return new Response("Store failed", { status: 500 }); // Stripe retries
  }
  return Response.json({ received: true });
}
