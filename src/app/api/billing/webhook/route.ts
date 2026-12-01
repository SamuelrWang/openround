import { linkCustomer, syncSubscription, verifyStripe } from "@/paywall/server";

type Sub = { id: string; customer: string; status: string; cancel_at_period_end?: boolean; current_period_end?: number; items?: { data?: { current_period_end?: number }[] } };

/**
 * Stripe webhook. checkout.session.completed links the customer to the account and turns Pro on;
 * customer.subscription.created / updated / deleted mirror the status, renewal date and cancel flag (Pro while
 * active or trialing). Newer API versions keep the period end on the subscription item, so read both.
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
    } else if (event.type.startsWith("customer.subscription.")) {
      const sub = o as unknown as Sub;
      const end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
      const status = event.type === "customer.subscription.deleted" ? "canceled" : sub.status;
      await syncSubscription(String(sub.customer), sub.id, status, end ? new Date(end * 1000).toISOString() : null, !!sub.cancel_at_period_end);
    }
  } catch (e) {
    console.error(e);
    return new Response("Store failed", { status: 500 }); // Stripe retries
  }
  return Response.json({ received: true });
}
