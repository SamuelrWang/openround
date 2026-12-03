import { CreditCard, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { BillingRefresh, CancelControl, PaymentForm } from "@/design/billing";
import { Card, CardHead, List, ListRow, PageHead } from "@/design/ui-page";
import { Button, EmptyState, Page, Pill, Row, Skeleton, Stack, Text } from "@/design/ui";
import { accountStatus, billingOverview, billingReady, FREE_LABEL, openSession, PRICE_LABEL, publishableKey, SESSION_COOKIE, type BillingOverview } from "@/paywall/server";

export const metadata: Metadata = { title: "Billing", robots: { index: false } };

type Q = Promise<Record<string, string | string[] | undefined>>;

/** Billing on our own page: plan, upgrade (Payment Element), cancel / resume, card, invoices. */
export default function BillingPage({ searchParams }: { searchParams: Q }) {
  return (
    <Page>
      <PageHead title="Billing" sub={`Openround Pro · unlimited MCP access · ${PRICE_LABEL}`} />
      <Suspense fallback={<Skeleton width="lg" />}>
        <Billing searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

const date = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const brand = (b: string) => (b === "amex" ? "Amex" : b.charAt(0).toUpperCase() + b.slice(1));
const INVOICE_TONE: Record<string, "accent" | "outline" | "ink"> = { paid: "ink", open: "accent", uncollectible: "outline", void: "outline" };

async function Billing({ searchParams }: { searchParams: Q }) {
  const q = await searchParams;
  const user = openSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!billingReady()) return <EmptyState icon={CreditCard} title="Billing is not open yet" sub="MCP access is free until then." />;
  if (!user)
    return (
      <Card>
        <CardHead title="Sign in to manage billing" sub={`${FREE_LABEL}, or unlimited for ${PRICE_LABEL}`} />
        <Row gap={2} wrap>
          <Button plain variant="primary" href="/api/auth/login?provider=github&next=%2Fbilling">Continue with GitHub</Button>
          <Button plain href="/api/auth/login?provider=google&next=%2Fbilling">Continue with Google</Button>
        </Row>
      </Card>
    );

  const returned = !!(q.paid || q.card || q.redirect_status);
  const [st, ov] = await Promise.all([accountStatus(user.id), billingOverview(user.id).catch((e) => (console.error(e), null as BillingOverview | null))]);
  const key = publishableKey();
  const pro = !!st?.pro;
  const end = st?.period_end ? date(st.period_end) : "the end of the period";
  const left = Math.max(0, (st?.day_limit ?? 0) - (st?.day_calls ?? 0));

  return (
    <Stack gap={4}>
      {returned && <BillingRefresh />}
      <Card>
        {pro ? (
          <CardHead
            title="Pro"
            sub={`Unlimited MCP access · ${PRICE_LABEL}${st?.period_end ? (st.cancel_at_period_end ? ` · ends ${end}` : ` · renews ${end}`) : ""}`}
            end={st?.cancel_at_period_end ? <Pill tone="outline">Cancels {end}</Pill> : st?.sub_status === "past_due" ? <Pill tone="accent">Payment due</Pill> : <Pill tone="accent">Active</Pill>}
          />
        ) : (
          <CardHead title="Free" sub={`${left} of ${st?.day_limit ?? 0} free MCP calls left ${st?.first_day ? "on day one" : "today"}`} end={st?.sub_status === "canceled" && st.period_end ? <Pill tone="outline">Pro ended {date(st.period_end)}</Pill> : undefined} />
        )}
        {st?.sub_status === "past_due" && <Text size="small" tone="negative">The last payment failed. Update the card to keep Pro.</Text>}
        {pro ? <CancelControl cancelAtEnd={!!st?.cancel_at_period_end} endLabel={end} /> : <PaymentForm mode="subscribe" publishableKey={key} priceLabel={PRICE_LABEL} />}
        {returned && <Text size="small" tone="muted">Checking the payment…</Text>}
      </Card>

      {st?.has_customer && (
        <Card>
          <CardHead title="Card" sub={ov?.card ? `${brand(ov.card.brand)} •••• ${ov.card.last4} · expires ${ov.card.exp}` : "No card on file"} />
          <PaymentForm mode="card" publishableKey={key} priceLabel={PRICE_LABEL} />
        </Card>
      )}

      {!!ov?.invoices.length && (
        <Card flush>
          <CardHead pad title="Invoices" sub={`Last ${ov.invoices.length}`} />
          <List>
            {ov.invoices.map((i) => (
              <ListRow
                key={i.id}
                tight
                end={
                  <Row gap={2} align="baseline">
                    <Pill tone={INVOICE_TONE[i.status] ?? "outline"}>{i.status}</Pill>
                    {(i.pdf ?? i.url) && (
                      <Button size="sm" variant="ghost" icon={ReceiptText} href={(i.pdf ?? i.url)!}>
                        Receipt
                      </Button>
                    )}
                  </Row>
                }
              >
                <Text>{i.amount}</Text>
                <Text size="small" tone="muted">{date(i.date)}</Text>
              </ListRow>
            ))}
          </List>
        </Card>
      )}
    </Stack>
  );
}
