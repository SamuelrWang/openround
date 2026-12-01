import { CreditCard, KeyRound, LogOut } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { AccountKey } from "@/design/account-key";
import { Card, CardHead } from "@/design/ui-page";
import { Button, EmptyState, Page, Pill, Row, Skeleton, Stack, Text } from "@/design/ui";
import { accountsReady, accountStatus, billingReady, FREE_CALLS, openSession, PRICE_LABEL, PRO_MONTHLY, SESSION_COOKIE } from "@/paywall/server";

export const metadata: Metadata = { title: "Connect your agent" };

/** MCP access: sign in, see calls used, make a key, subscribe. Pages and downloads stay free without an account. */
export default function ConnectPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Page>
      <Suspense fallback={<Card><Skeleton width="lg" /></Card>}>
        <Account searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

const ERRORS: Record<string, string> = { signin: "Sign-in did not finish. Try again.", billing: "Checkout could not start. Try again." };

async function Account({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const user = openSession((await cookies()).get(SESSION_COOKIE)?.value);
  const error = ERRORS[String(q.error ?? "")];

  if (!accountsReady()) return <EmptyState icon={KeyRound} title="Accounts are not open yet" sub="The MCP server needs no key until then." />;

  if (!user)
    return (
      <Card>
        <CardHead title="Connect your agent" sub={`${FREE_CALLS} free MCP calls, then ${PRICE_LABEL}`} />
        <Row gap={2} wrap>
          <Button plain variant="primary" href="/api/auth/login?provider=github">Continue with GitHub</Button>
          <Button plain href="/api/auth/login?provider=google">Continue with Google</Button>
        </Row>
        {error && <Text size="small" tone="negative">{error}</Text>}
      </Card>
    );

  const st = await accountStatus(user.id);
  const pro = !!st?.pro;
  const used = st?.calls_used ?? 0;
  return (
    <Stack gap={4}>
      <Card>
        <CardHead
          title={user.email || "Your account"}
          sub={pro ? `${(st?.period_calls ?? 0).toLocaleString("en-US")} of ${PRO_MONTHLY.toLocaleString("en-US")} calls this month` : `${Math.max(0, FREE_CALLS - used)} of ${FREE_CALLS} free calls left`}
          end={
            <>
              <Pill tone={pro ? "accent" : "well"}>{pro ? "Subscribed" : "Free"}</Pill>
              <Button plain variant="ghost" size="sm" icon={LogOut} href="/api/auth/logout">Sign out</Button>
            </>
          }
        />
        {q.subscribed && !pro && <Text size="small" tone="muted">Payment received. Access turns on within a minute.</Text>}
        {billingReady() && (
          <Row gap={2}>
            {pro ? (
              <Button plain icon={CreditCard} href="/api/billing/portal">Manage billing</Button>
            ) : (
              <Button plain variant={used >= FREE_CALLS ? "primary" : "secondary"} icon={CreditCard} href="/api/billing/checkout">Subscribe · {PRICE_LABEL}</Button>
            )}
          </Row>
        )}
        {error && <Text size="small" tone="negative">{error}</Text>}
      </Card>
      <AccountKey prefix={st?.key_prefix ?? null} lastUsed={st?.key_last_used ?? null} />
    </Stack>
  );
}
