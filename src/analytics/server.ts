/**
 * First-party analytics, server side: store one event, read the summary. Supabase Postgres through PostgREST with
 * plain fetch (as src/paywall/server.ts), the service key from env; the table and functions are in
 * supabase/migrations/*_analytics.sql. Never imported by client code.
 */
import { createHash } from "node:crypto";

const env = () => ({
  url: (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, ""),
  service: process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  salt: process.env.ANALYTICS_SALT ?? "",
});

/** Events are stored only when the database and the salt are set; otherwise the site counts nothing. */
export const analyticsReady = () => {
  const e = env();
  return !!(e.url && e.service && e.salt);
};

/** The free Supabase project sleeps when idle and its first answer took 5.3 s. Under the /api/a route's maxDuration. */
const RPC_TIMEOUT_MS = 20_000;

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { url, service } = env();
  const headers: Record<string, string> = { apikey: service, "Content-Type": "application/json" };
  // Legacy service_role keys are JWTs and also go in Authorization; new sb_secret_ keys go in apikey only.
  if (service.startsWith("eyJ")) headers.Authorization = `Bearer ${service}`;
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args), cache: "no-store", signal: AbortSignal.timeout(RPC_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`analytics ${fn}: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

/**
 * The visitor's code for today: never the IP or user agent themselves, and a new code every UTC day (the date is
 * in the hash), so visits can be counted per day but a visitor can't be followed across days.
 */
export function visitorHash(ip: string, ua: string, now = new Date()) {
  return createHash("sha256").update(`${env().salt}|${now.toISOString().slice(0, 10)}|${ip}|${ua}`).digest("hex").slice(0, 32);
}

export type TrackedEvent = {
  type: "pageview" | "leave";
  session: string;
  visitor: string;
  path: string;
  referrer: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  country: string | null;
  device: "phone" | "tablet" | "desktop" | null;
  duration: number | null;
};

/**
 * One attempt only: the insert has no key to recognise a repeat, and after a timeout or 5xx it may already have
 * been stored, so a retry could count the same view twice.
 */
export const track = (e: TrackedEvent) =>
  rpc<null>("analytics_track", {
    p_type: e.type,
    p_session: e.session,
    p_visitor: e.visitor,
    p_path: e.path,
    p_referrer: e.referrer,
    p_utm_source: e.utmSource,
    p_utm_medium: e.utmMedium,
    p_utm_campaign: e.utmCampaign,
    p_country: e.country,
    p_device: e.device,
    p_duration: e.duration,
  });

export type Summary = {
  hours: number;
  /** Distinct daily visitor hashes in the window: people only for a window of one day or less. */
  visitors: number;
  /** Average of `daily` visitors over full days from the first day with visits (today left out): people a day, for longer windows. */
  avg_daily_visitors: number;
  daily: { day: string; visitors: number; visits: number }[];
  visits: number;
  pageviews: number;
  avg_time_ms: number;
  median_time_ms: number;
  pages_per_visit: number;
  share_moving_on: number;
  top_paths: { path: string; pageviews: number; time_ms: number }[];
  top_referrers: { referrer_host: string; visits: number }[];
  top_moves: { from_path: string; to_path: string; moves: number }[];
};

/** The windows /stats and `npm run stats` show. */
export const WINDOWS = [
  { id: "24h", label: "24 hours", hours: 24 },
  { id: "7d", label: "7 days", hours: 24 * 7 },
  { id: "30d", label: "30 days", hours: 24 * 30 },
] as const;

/** The visitor hash changes every UTC day, so only a window of one day can count distinct visitors. */
export const multiDay = (hours: number) => hours > 24;
export const visitorsLabel = (hours: number) => (multiDay(hours) ? "Visitors a day, average" : "Visitors");
export const visitorsValue = (s: Summary) => (multiDay(s.hours) ? s.avg_daily_visitors : s.visitors);

/** Reading needs the database only (no salt). */
export const summaryReady = () => {
  const e = env();
  return !!(e.url && e.service);
};

export const summary = (hours: number) => rpc<Summary>("analytics_summary", { p_hours: hours });

/** "2m 05s", "48s": time on site. */
export function duration(ms: number) {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
}
