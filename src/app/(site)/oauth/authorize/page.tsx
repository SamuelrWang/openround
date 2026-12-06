import { KeyRound, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { Suspense } from "react";
import { Card, CardHead } from "@/design/ui-page";
import { Button, EmptyState, Page, Row, Skeleton } from "@/design/ui";
import { checkAuthorize, requestOrigin, withParams } from "@/paywall/oauth";
import { accountsReady, FREE_LABEL, openSession, SESSION_COOKIE } from "@/paywall/server";

export const metadata: Metadata = { title: "Connect an app", robots: { index: false } };

type Q = Promise<Record<string, string | string[] | undefined>>;

/**
 * MCP OAuth consent (authorization endpoint). An MCP client opens this in the browser: sign in with GitHub or
 * Google if needed, then Allow posts to /oauth/approve, which sends a code back to the app. Never framed
 * (next.config headers).
 */
export default function AuthorizePage({ searchParams }: { searchParams: Q }) {
  return (
    <Page>
      <Suspense fallback={<Skeleton width="lg" />}>
        <Consent searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function Consent({ searchParams }: { searchParams: Q }) {
  const raw = await searchParams;
  const q = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const origin = requestOrigin(await headers());
  if (!accountsReady()) return <EmptyState as="h1" icon={KeyRound} title="Accounts are not open yet" sub="Try again later." />;

  const r = checkAuthorize(q, origin);
  if (!r.ok) return <EmptyState as="h1" icon={KeyRound} title="Can't connect this app" sub={r.message} />;

  const { client, redirect_uri, state } = r.req;
  const host = (() => {
    const u = new URL(redirect_uri);
    return u.protocol === "http:" || u.protocol === "https:" ? u.host : u.protocol.replace(/:$/, "");
  })();
  const here = `/oauth/authorize?${new URLSearchParams(q as Record<string, string>)}`;
  const user = openSession((await cookies()).get(SESSION_COOKIE)?.value);

  if (!user)
    return (
      <Card>
        <CardHead as="h1" title={`Sign in to connect ${client.n}`} sub={`Sends access to ${host} · ${FREE_LABEL}`} />
        <Row gap={2} wrap>
          <Button plain variant="primary" href={`/api/auth/login?provider=github&next=${encodeURIComponent(here)}`}>Continue with GitHub</Button>
          <Button plain href={`/api/auth/login?provider=google&next=${encodeURIComponent(here)}`}>Continue with Google</Button>
        </Row>
      </Card>
    );

  return (
    <Card>
      <CardHead as="h1" title={`Give ${host} access to Openround`} sub={`Calls itself “${client.n}” · ${user.email || "your account"} · uses your MCP calls`} />
      <form action="/oauth/approve" method="post">
        {Object.entries(q).map(([k, v]) => (v == null ? null : <input key={k} type="hidden" name={k} value={v} />))}
        <Row gap={2} wrap>
          <Button submit variant="primary" icon={ShieldCheck}>Allow</Button>
          <Button plain href={withParams(redirect_uri, { error: "access_denied", state, iss: origin })}>Cancel</Button>
        </Row>
      </form>
    </Card>
  );
}
