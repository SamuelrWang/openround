/**
 * MCP paywall, server side: accounts, API keys and call metering in the `openround` Supabase project, sign-in
 * through Supabase Auth (GitHub / Google, PKCE), and the $3.99/month subscription through Stripe. Plain fetch, no
 * SDKs. Tables sit in the unexposed `paywall` schema; only the service role may call the functions that touch
 * them (migration `mcp_paywall`).
 *
 * Plan (Samuel 2026-12-01): an account is required; every tool call counts. Free accounts get FREE_FIRST_DAY calls
 * in the 24 hours after their first call, then FREE_DAILY per UTC day; a subscription gives unlimited calls. The data
 * is open on GitHub anyway, so the free tier is a daily taste, the subscription is for real use. Pages and downloads
 * stay free; only the MCP server is metered (migration `mcp_paywall_daily_free_allowance`).
 *
 * Off unless MCP_PAYWALL=on and the Supabase keys are set, so dev and tests run the open server; always off in lite.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { LITE, SITE_URL } from "@/config";

/** Free calls in the first 24 hours after an account's first call. */
export const FREE_FIRST_DAY = 75;
/** Free calls per UTC day after that. */
export const FREE_DAILY = 25;
export const FREE_LABEL = `${FREE_FIRST_DAY} free MCP calls on day one, then ${FREE_DAILY} a day`;
/** Monthly cap for subscribers; 0 = unlimited (Samuel 2026-12-01: Pro is full, unlimited MCP access). The per-IP rate limit in the route still applies. */
export const PRO_MONTHLY = 0;
/** Answers start saying how many of today's free calls are left from here down. */
export const WARN_AT = 5;
export const PRICE_LABEL = "$3.99/month";
/** Where accounts, keys and billing live: the profile page. */
export const CONNECT_URL = `${SITE_URL}/profile`;

const env = () => ({
  url: (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, ""),
  publishable: process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  service: process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
});

/** Sign-in and accounts work (keys can be made) once Supabase is configured. */
export const accountsReady = () => {
  const e = env();
  return !!(e.url && e.publishable && e.service);
};
/** Tool calls need a key and are metered. */
/** Never in lite (src/config.ts): the lite site has no accounts or OAuth, so the MCP server is free there. */
export const paywallOn = () => !LITE && process.env.MCP_PAYWALL === "on" && accountsReady();
export const billingReady = () => !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID && publishableKey());

// ---------- keys ----------

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");
export function newKey() {
  const key = `ork_${randomBytes(24).toString("base64url")}`;
  return { key, hash: hashKey(key), prefix: key.slice(0, 10) };
}

// ---------- database (service role, functions only) ----------

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { url, service } = env();
  const headers: Record<string, string> = { apikey: service, "Content-Type": "application/json" };
  // Legacy service_role keys are JWTs and also go in Authorization; new sb_secret_ keys go in apikey only.
  if (service.startsWith("eyJ")) headers.Authorization = `Bearer ${service}`;
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args), cache: "no-store" });
  if (!res.ok) throw new Error(`paywall ${fn}: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

export type Meter =
  | { status: "ok"; plan: "free"; remaining: number; limit: number; resets: string }
  | { status: "ok"; plan: "pro"; remaining: number | null }
  | { status: "free_used"; plan: "free"; used: number; limit: number; resets: string }
  | { status: "pro_limit"; plan: "pro"; resets: string }
  | { status: "invalid" };

export const meter = (key: string) => rpc<Meter>("mcp_meter", { p_hash: hashKey(key), p_first: FREE_FIRST_DAY, p_daily: FREE_DAILY, p_pro: PRO_MONTHLY });

export const upsertAccount = (id: string, email: string) => rpc<null>("mcp_account_upsert", { p_id: id, p_email: email });

/** A key for one OAuth client (replaces that client's old key only; the manual key and other apps keep working). */
export async function createOAuthKey(account: string, client: string) {
  const k = newKey();
  await rpc<null>("mcp_oauth_key_create", { p_account: account, p_hash: k.hash, p_prefix: k.prefix, p_client: client });
  return k;
}
export const revokeOAuthKeys = (account: string) => rpc<number>("mcp_oauth_revoke_all", { p_account: account });

/** A new key for the account (the old one stops working). The plain key is returned once and never stored. */
export async function createKey(account: string) {
  const k = newKey();
  await rpc<null>("mcp_key_create", { p_account: account, p_hash: k.hash, p_prefix: k.prefix });
  return k;
}

export type AccountStatus = {
  email: string;
  /** Lifetime tool calls. */
  calls_used: number;
  /** Free plan today: calls used, the day's limit, when it resets (null before the first call), and whether it is day one. */
  day_calls: number;
  day_limit: number;
  day_resets: string | null;
  first_day: boolean;
  pro: boolean;
  period_calls: number;
  period_start: string | null;
  has_customer: boolean;
  /** Stripe subscription status (active, past_due, canceled…), its current period end, and whether it ends there. */
  sub_status: string | null;
  period_end: string | null;
  cancel_at_period_end: boolean;
  key_prefix: string | null;
  key_last_used: string | null;
  /** Apps connected through MCP OAuth (one key each). */
  apps: { client: string; connected: string; last_used: string | null }[];
};
export const accountStatus = (id: string) => rpc<AccountStatus | null>("mcp_account_status", { p_account: id, p_first: FREE_FIRST_DAY, p_daily: FREE_DAILY });
export const accountCustomer = (id: string) => rpc<string | null>("mcp_account_customer", { p_account: id });
/** Mirror a Stripe subscription onto the account: Pro while active or trialing. */
export const syncSubscription = (customer: string, subscription: string, status: string, periodEnd: string | null, cancel: boolean) =>
  rpc<null>("mcp_sync_subscription", { p_customer: customer, p_subscription: subscription, p_status: status, p_period_end: periodEnd, p_cancel: cancel });

// ---------- session (our own signed cookie: account id + email) ----------

export const SESSION_COOKIE = "or_session";
export const PKCE_COOKIE = "or_pkce";
/** Where to land after sign-in (e.g. back to an OAuth consent). Same-site paths only. */
export const NEXT_COOKIE = "or_next";
export function safeNext(p: string | null | undefined) {
  // URL parsing drops tabs and newlines ("/\t/evil.com" → //evil.com), so refuse control characters, then make sure it resolves on this site.
  if (!p || p.length > 4000 || !p.startsWith("/") || p.startsWith("//") || p.includes("\\") || /[\u0000-\u001f\u007f]/.test(p)) return null;
  const u = new URL(p, "https://same.invalid");
  return u.origin === "https://same.invalid" ? `${u.pathname}${u.search}` : null;
}
const SESSION_DAYS = 30;

const sessionSecret = () => process.env.PAYWALL_SESSION_SECRET || createHash("sha256").update(`openround-session:${env().service}`).digest("hex");
const sign = (body: string) => createHmac("sha256", sessionSecret()).update(body).digest("base64url");

/** A signed, expiring token of kind `kind` (OAuth client ids and codes use it too; no table needed). */
export function seal(kind: string, data: Record<string, unknown>, ttlSeconds: number) {
  const body = Buffer.from(JSON.stringify({ ...data, k: kind, exp: Date.now() + ttlSeconds * 1000 })).toString("base64url");
  return `${body}.${sign(body)}`;
}
export function unseal<T>(kind: string, token: string | null | undefined): T | null {
  const [body, mac] = (token ?? "").split(".");
  if (!body || !mac) return null;
  const want = Buffer.from(sign(body));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const d = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T & { k: string; exp: number };
    return d.k === kind && d.exp > Date.now() ? d : null;
  } catch {
    return null;
  }
}

export function sealSession(user: { id: string; email: string }) {
  const body = Buffer.from(JSON.stringify({ id: user.id, email: user.email, exp: Date.now() + SESSION_DAYS * 864e5 })).toString("base64url");
  return `${body}.${sign(body)}`;
}
export function openSession(value: string | undefined): { id: string; email: string } | null {
  if (!value || !accountsReady()) return null;
  const [body, mac] = value.split(".");
  if (!body || !mac) return null;
  const want = Buffer.from(sign(body));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { id: string; email: string; exp: number; k?: string };
    // Tokens made by seal() carry a kind and are never sessions.
    return s.exp > Date.now() && s.k === undefined && typeof s.id === "string" ? { id: s.id, email: s.email } : null;
  } catch {
    return null;
  }
}
export const cookieOptions = (maxAgeSeconds: number) => ({ httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: maxAgeSeconds });
export const SESSION_MAX_AGE = SESSION_DAYS * 86400;

// ---------- Supabase Auth (OAuth with PKCE) ----------

export const PROVIDERS = ["github", "google"] as const;
export type Provider = (typeof PROVIDERS)[number];

export function pkce() {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}
export const authorizeUrl = (provider: Provider, redirectTo: string, challenge: string) =>
  `${env().url}/auth/v1/authorize?${new URLSearchParams({ provider, redirect_to: redirectTo, code_challenge: challenge, code_challenge_method: "s256" })}`;

/** Trade the OAuth code for the signed-in user. */
export async function exchangeCode(code: string, verifier: string): Promise<{ id: string; email: string }> {
  const { url, publishable } = env();
  const res = await fetch(`${url}/auth/v1/token?grant_type=pkce`, { method: "POST", headers: { apikey: publishable, "Content-Type": "application/json" }, body: JSON.stringify({ auth_code: code, code_verifier: verifier }), cache: "no-store" });
  if (!res.ok) throw new Error(`auth exchange: ${res.status}`);
  const j = (await res.json()) as { user?: { id: string; email?: string } };
  if (!j.user?.id) throw new Error("auth exchange: no user");
  return { id: j.user.id, email: j.user.email ?? "" };
}

// ---------- Stripe (REST, form-encoded; our own billing page, no hosted Checkout or portal) ----------

async function stripe<T>(path: string, params: Record<string, string> | null = {}, method: "GET" | "POST" | "DELETE" = "POST", idempotency?: string): Promise<T> {
  const qs = method === "GET" && params ? `?${new URLSearchParams(params)}` : "";
  const headers: Record<string, string> = { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" };
  if (idempotency) headers["Idempotency-Key"] = idempotency;
  const res = await fetch(`https://api.stripe.com/v1/${path}${qs}`, { method, headers, body: method === "GET" || !params ? undefined : new URLSearchParams(params), cache: "no-store" });
  if (!res.ok) throw new Error(`stripe ${method} ${path}: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

export const publishableKey = () => process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? process.env.STRIPE_PUBLISHABLE_KEY ?? "";

type StripeSub = { id: string; customer: string; status: string; cancel_at_period_end: boolean; current_period_end?: number; items?: { data?: { current_period_end?: number }[] }; latest_invoice?: { id: string; status: string; confirmation_secret?: { client_secret: string } | null } | string | null; default_payment_method?: StripeCard | string | null };
type StripeCard = { id: string; card?: { brand: string; last4: string; exp_month: number; exp_year: number } };

const periodEnd = (sub: StripeSub) => {
  const end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  return end ? new Date(end * 1000).toISOString() : null;
};
/** Mirror a Stripe subscription onto the account now (the webhook does the same; this keeps the page current without waiting). */
export const mirror = (sub: StripeSub) => syncSubscription(String(sub.customer), sub.id, sub.status, periodEnd(sub), !!sub.cancel_at_period_end);

/** Fetch one subscription and mirror its current state (webhook: never trust the event body's snapshot). */
export async function mirrorById(id: string) {
  await mirror(await stripe<StripeSub>(`subscriptions/${encodeURIComponent(id)}`, {}, "GET"));
}

const accountBilling = (id: string) => rpc<{ customer: string | null; subscription: string | null } | null>("mcp_account_billing", { p_account: id });

/** The account's Stripe customer, created on first use. */
async function ensureCustomer(user: { id: string; email: string }) {
  const have = await accountCustomer(user.id);
  if (have) return have;
  const c = await stripe<{ id: string }>("customers", { ...(user.email ? { email: user.email } : {}), "metadata[account]": user.id }, "POST", `customer-${user.id}`);
  await rpc<null>("mcp_set_customer", { p_account: user.id, p_customer: c.id });
  return (await accountCustomer(user.id)) ?? c.id;
}

/**
 * Start (or resume paying for) the subscription. Reuses an incomplete one, cancels stale extras, refuses a
 * second active one. Returns the client secret for the Payment Element.
 */
export async function startSubscription(user: { id: string; email: string }): Promise<{ clientSecret: string } | { already: true }> {
  const customer = await ensureCustomer(user);
  const subs = await stripe<{ data: StripeSub[] }>("subscriptions", { customer, status: "all", limit: "20", "expand[]": "data.latest_invoice.confirmation_secret" }, "GET");
  if (subs.data.some((s) => ["active", "trialing", "past_due"].includes(s.status))) return { already: true };
  const open = subs.data.filter((s) => s.status === "incomplete");
  const reuse = open.find((s) => typeof s.latest_invoice === "object" && s.latest_invoice?.confirmation_secret?.client_secret);
  for (const s of open) if (s !== reuse) await stripe(`subscriptions/${s.id}`, null, "DELETE").catch(() => null);
  const sub =
    reuse ??
    (await stripe<StripeSub>("subscriptions", {
      customer,
      "items[0][price]": process.env.STRIPE_PRICE_ID!,
      payment_behavior: "default_incomplete",
      "payment_settings[save_default_payment_method]": "on_subscription",
      "metadata[account]": user.id,
      "expand[]": "latest_invoice.confirmation_secret",
    }));
  await mirror(sub);
  const secret = typeof sub.latest_invoice === "object" ? sub.latest_invoice?.confirmation_secret?.client_secret : null;
  if (!secret) throw new Error(`subscription ${sub.id}: no confirmation secret`);
  return { clientSecret: secret };
}

/** The account's current subscription straight from Stripe (null if none). */
async function currentSub(account: string) {
  const b = await accountBilling(account);
  if (!b?.customer) return null;
  const subs = await stripe<{ data: StripeSub[] }>("subscriptions", { customer: b.customer, status: "all", limit: "10", "expand[]": "data.default_payment_method" }, "GET");
  const rank = (s: StripeSub) => ["active", "trialing", "past_due", "unpaid", "incomplete", "canceled", "incomplete_expired"].indexOf(s.status);
  return subs.data.sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/** Pull the subscription from Stripe and mirror it (after paying, or when the page loads with ?paid=1). */
export async function refreshSubscription(account: string) {
  const sub = await currentSub(account);
  if (sub) await mirror(sub);
  return sub;
}

/** Cancel at the end of the paid period, or undo that. */
export async function setCancelAtPeriodEnd(account: string, cancel: boolean) {
  const sub = await currentSub(account);
  if (!sub || !["active", "trialing", "past_due"].includes(sub.status)) throw new Error("no active subscription");
  await mirror(await stripe<StripeSub>(`subscriptions/${sub.id}`, { cancel_at_period_end: String(cancel) }));
}

/** A SetupIntent to add or replace the card (Payment Element in setup mode). */
export async function cardSetup(user: { id: string; email: string }) {
  const customer = await ensureCustomer(user);
  const si = await stripe<{ client_secret: string }>("setup_intents", { customer, usage: "off_session", "automatic_payment_methods[enabled]": "true", "metadata[account]": user.id });
  return si.client_secret;
}

/** After a SetupIntent succeeds: make that card the default and retry an unpaid invoice. */
export async function applyCard(account: string, setupIntent: string) {
  const b = await accountBilling(account);
  if (!b?.customer) throw new Error("no customer");
  const si = await stripe<{ customer: string; status: string; payment_method: string }>(`setup_intents/${encodeURIComponent(setupIntent)}`, {}, "GET");
  if (si.customer !== b.customer || si.status !== "succeeded") throw new Error("setup intent does not belong to this account");
  await stripe(`customers/${b.customer}`, { "invoice_settings[default_payment_method]": si.payment_method });
  const sub = await currentSub(account);
  if (sub && ["active", "trialing", "past_due", "unpaid"].includes(sub.status)) {
    await stripe(`subscriptions/${sub.id}`, { default_payment_method: si.payment_method });
    const open = await stripe<{ data: { id: string }[] }>("invoices", { customer: b.customer, subscription: sub.id, status: "open", limit: "3" }, "GET");
    for (const inv of open.data) await stripe(`invoices/${inv.id}/pay`, { payment_method: si.payment_method }).catch(() => null);
    await refreshSubscription(account);
  }
}

export type BillingOverview = {
  card: { brand: string; last4: string; exp: string } | null;
  invoices: { id: string; date: string; amount: string; status: string; url: string | null; pdf: string | null }[];
};

/** Card on file and recent invoices for the billing page. */
export async function billingOverview(account: string): Promise<BillingOverview> {
  const b = await accountBilling(account);
  if (!b?.customer) return { card: null, invoices: [] };
  const [cust, inv, sub] = await Promise.all([
    stripe<{ invoice_settings?: { default_payment_method?: StripeCard | null } }>(`customers/${b.customer}`, { "expand[]": "invoice_settings.default_payment_method" }, "GET"),
    stripe<{ data: { id: string; created: number; amount_paid: number; amount_due: number; currency: string; status: string; hosted_invoice_url: string | null; invoice_pdf: string | null }[] }>("invoices", { customer: b.customer, limit: "12" }, "GET"),
    currentSub(account),
  ]);
  const pm = (typeof sub?.default_payment_method === "object" ? sub.default_payment_method : null) ?? cust.invoice_settings?.default_payment_method ?? null;
  const money = (cents: number, cur: string) => new Intl.NumberFormat("en-US", { style: "currency", currency: cur.toUpperCase() }).format(cents / 100);
  return {
    card: pm?.card ? { brand: pm.card.brand, last4: pm.card.last4, exp: `${String(pm.card.exp_month).padStart(2, "0")}/${String(pm.card.exp_year).slice(-2)}` } : null,
    invoices: inv.data
      .filter((i) => i.status !== "draft")
      .map((i) => ({ id: i.id, date: new Date(i.created * 1000).toISOString(), amount: money(i.status === "paid" ? i.amount_paid : i.amount_due, i.currency), status: i.status, url: i.hosted_invoice_url, pdf: i.invoice_pdf })),
  };
}

/** Verify a Stripe webhook (Stripe-Signature: t=…,v1=…) against the raw body; 5-minute tolerance. */
export function verifyStripe(raw: string, header: string | null, secret = process.env.STRIPE_WEBHOOK_SECRET ?? "", now = Date.now()) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const t = Number(parts.t);
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !sigs.length || Math.abs(now / 1000 - t) > 300) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex"));
  return sigs.some((s) => {
    const got = Buffer.from(s);
    return got.length === want.length && timingSafeEqual(got, want);
  });
}
