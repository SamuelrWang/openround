import { CreditCard, KeyRound, LogOut, Plug, Sparkles } from "lucide-react";
import { cookies } from "next/headers";
import { AccountKey } from "@/design/account-key";
import { untilText } from "@/paywall/gate";
import { Card, CardHead, List, ListRow } from "@/design/ui-page";
import { Button, EmptyState, Pill, Row, Stack, Text } from "@/design/ui";
import { accountsReady, accountStatus, billingReady, FREE_LABEL, openSession, PRICE_LABEL, SESSION_COOKIE, type AccountStatus } from "@/paywall/server";

const ERRORS: Record<string, string> = { signin: "Sign-in did not finish. Try again.", billing: "Billing could not open. Try again." };

/**
 * MCP access on /profile: sign in, the plan (calls left, upgrade, billing), the key. Reads the session cookie, so render it inside
 * <Suspense>. Pages and downloads stay free without an account.
 */
export async function McpAccess({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const user = openSession((await cookies()).get(SESSION_COOKIE)?.value);
  const error = ERRORS[String(q.error ?? "")];

  if (!accountsReady()) return <EmptyState icon={KeyRound} title="Accounts are not open yet" sub="The MCP server needs no key until then." />;

  if (!user)
    return (
      <Card>
        <CardHead title="Connect your agent" sub={`${FREE_LABEL}, or unlimited for ${PRICE_LABEL}`} />
        <Row gap={2} wrap>
          <Button plain variant="primary" href="/api/auth/login?provider=github">Continue with GitHub</Button>
          <Button plain href="/api/auth/login?provider=google">Continue with Google</Button>
        </Row>
        {error && <Text size="small" tone="negative">{error}</Text>}
      </Card>
    );

  const st = await accountStatus(user.id);
  return (
    <Stack gap={4}>
      <Card>
        <CardHead title={user.email || "Your account"} sub="Signed in" end={<Button plain variant="ghost" size="sm" icon={LogOut} href="/api/auth/logout">Sign out</Button>} />
        {error && <Text size="small" tone="negative">{error}</Text>}
      </Card>
      <PlanCard st={st} subscribed={!!q.subscribed} />
      {!!st?.apps?.length && <ConnectedApps apps={st.apps} />}
      <AccountKey prefix={st?.key_prefix ?? null} lastUsed={st?.key_last_used ?? null} />
    </Stack>
  );
}

const date = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/**
 * The plan: Free shows calls left and Upgrade; Pro shows unlimited access, renewal or end date, and Manage
 * billing (Stripe's portal: cancel, resume, card, invoices). Buttons only when Stripe is configured.
 */
function PlanCard({ st, subscribed }: { st: AccountStatus | null; subscribed: boolean }) {
  const billing = billingReady();
  const pro = !!st?.pro;
  const limit = st?.day_limit ?? 0;
  const left = Math.max(0, limit - (st?.day_calls ?? 0));
  const resets = st?.day_resets ? ` · resets ${untilText(st.day_resets)}` : "";
  const manage = billing && st?.has_customer && <Button plain icon={CreditCard} href="/api/billing/portal">Manage billing</Button>;
  if (pro) {
    const when = st?.period_end ? (st.cancel_at_period_end ? ` · ends ${date(st.period_end)}` : ` · renews ${date(st.period_end)}`) : "";
    return (
      <Card>
        <CardHead title="Pro" sub={`Unlimited MCP access · ${PRICE_LABEL}${when}`} end={<>{st?.cancel_at_period_end ? <Pill tone="outline">Cancels at period end</Pill> : <Pill tone="accent">Active</Pill>}{manage}</>} />
        {st?.sub_status === "past_due" && <Text size="small" tone="negative">Last payment failed. Update the card in Manage billing to keep access.</Text>}
        <Text size="small" tone="muted">{(st?.period_calls ?? 0).toLocaleString("en-US")} calls this month</Text>
      </Card>
    );
  }
  const ended = st?.sub_status === "canceled" && st.period_end ? `Pro ended ${date(st.period_end)} · ` : "";
  return (
    <Card>
      <CardHead
        title="Free"
        sub={`${ended}${left} of ${limit} free MCP calls left ${st?.first_day ? "on day one" : "today"}${resets}`}
        end={
          <>
            {manage}
            {billing && <Button plain variant={left === 0 ? "primary" : "secondary"} icon={Sparkles} href="/api/billing/checkout">Upgrade · {PRICE_LABEL}</Button>}
          </>
        }
      />
      {subscribed && <Text size="small" tone="muted">Payment received. Pro turns on within a minute; reload to see it.</Text>}
      <Text size="small" tone="muted">{FREE_LABEL}{billing ? ". Pro: unlimited." : ""}</Text>
    </Card>
  );
}

/** Apps that signed in through MCP OAuth (one key each). Disconnect revokes them all; the manual key keeps working. */
function ConnectedApps({ apps }: { apps: NonNullable<AccountStatus["apps"]> }) {
  return (
    <Card flush>
      <CardHead
        pad
        title="Connected apps"
        sub={`${apps.length} signed in with MCP OAuth`}
        end={
          <form action="/api/account/apps" method="post">
            <Button submit size="sm" icon={Plug}>Disconnect all</Button>
          </form>
        }
      />
      <List>
        {apps.map((a) => (
          <ListRow key={a.client} tight end={<Text size="small" tone="muted">{a.last_used ? `Used ${date(a.last_used)}` : "Not used yet"}</Text>}>
            <Text>{a.client.split(" · ")[0]}</Text>
            <Text size="small" tone="muted">Connected {date(a.connected)}</Text>
          </ListRow>
        ))}
      </List>
    </Card>
  );
}
