import { linkCustomer, setPro, verifyStripe } from "@/paywall/server";

/** Subscriber states that keep MCP access. */
const ACTIVE = new Set(["active", "trialing"]);

/**
 * Stripe webhook. Events: checkout.session.completed (links the customer to the account and turns the plan on),
 * customer.subscription.updated / deleted (follows the subscription's status).
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyStripe(raw, req.headers.get("stripe-signature"))) return new Response("Bad signature", { status: 400 });
  const event = JSON.parse(raw) as { type: string; data: { object: Record<string, unknown> } };
  const o = event.data.object;
  try {
    if (event.type === "checkout.session.completed" && o.mode === "subscription") {
      const account = (o.client_reference_id as string) || (o.metadata as Record<string, string> | undefined)?.account;
      if (account && o.customer) await linkCustomer(account, String(o.customer), String(o.subscription ?? ""));
    } else if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted" || event.type === "customer.subscription.created") {
      await setPro(String(o.customer), String(o.id), event.type !== "customer.subscription.deleted" && ACTIVE.has(String(o.status)));
    }
  } catch (e) {
    console.error(e);
    return new Response("Store failed", { status: 500 }); // Stripe retries
  }
  return Response.json({ received: true });
}
