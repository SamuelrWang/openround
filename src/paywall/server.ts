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
 * Off unless MCP_PAYWALL=on and the Supabase keys are set, so dev and tests run the open server.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { SITE_URL } from "@/config";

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
export const paywallOn = () => process.env.MCP_PAYWALL === "on" && accountsReady();
export const billingReady = () => !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID);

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
export const linkCustomer = (account: string, customer: string, subscription: string) => rpc<null>("mcp_link_customer", { p_account: account, p_customer: customer, p_subscription: subscription });
/** Mirror a Stripe subscription onto the account: Pro while active or trialing. */
export const syncSubscription = (customer: string, subscription: string, status: string, periodEnd: string | null, cancel: boolean) =>
  rpc<null>("mcp_sync_subscription", { p_customer: customer, p_subscription: subscription, p_status: status, p_period_end: periodEnd, p_cancel: cancel });

// ---------- session (our own signed cookie: account id + email) ----------

export const SESSION_COOKIE = "or_session";
export const PKCE_COOKIE = "or_pkce";
/** Where to land after sign-in (e.g. back to an OAuth consent). Same-site paths only. */
export const NEXT_COOKIE = "or_next";
export const safeNext = (p: string | null | undefined) => (p && p.startsWith("/") && !p.startsWith("//") && !p.includes("\\") && p.length < 4000 ? p : null);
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

// ---------- Stripe (REST, form-encoded) ----------

async function stripe<T>(path: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`stripe ${path}: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

export async function checkoutUrl(user: { id: string; email: string }) {
  const customer = await accountCustomer(user.id);
  const s = await stripe<{ url: string }>("checkout/sessions", {
    mode: "subscription",
    "line_items[0][price]": process.env.STRIPE_PRICE_ID!,
    "line_items[0][quantity]": "1",
    client_reference_id: user.id,
    "metadata[account]": user.id,
    "subscription_data[metadata][account]": user.id,
    success_url: `${CONNECT_URL}?subscribed=1`,
    cancel_url: CONNECT_URL,
    ...(customer ? { customer } : user.email ? { customer_email: user.email } : {}),
  });
  return s.url;
}

export async function portalUrl(account: string) {
  const customer = await accountCustomer(account);
  if (!customer) return null;
  return (await stripe<{ url: string }>("billing_portal/sessions", { customer, return_url: CONNECT_URL })).url;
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
