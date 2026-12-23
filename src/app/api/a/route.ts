import { after, type NextRequest } from "next/server";
import { analyticsReady, track, visitorHash, type TrackedEvent } from "@/analytics/server";
import { SITE_URL } from "@/config";
import { ipLimiter, ipOf } from "@/lib/ip-limit";

/**
 * First-party analytics beacon (src/analytics/beacon.tsx posts here): one page view, or the visible time spent on
 * one. Always answers 204, stored or not, so counting can never break a page. Nothing is stored while the
 * database or ANALYTICS_SALT is unset, for bots, for posts from other sites, or past the per-IP limit. Never stores the IP or user agent:
 * only the day's visitor hash (src/analytics/server.ts).
 */

/** Seconds. The event is stored after the response, waiting up to 20 s for a sleeping database (src/analytics/server.ts). */
export const maxDuration = 30;

const MAX_BYTES = 2048;
/** Events per IP per minute (src/lib/ip-limit.ts: in memory, per server instance). */
const rateLimited = ipLimiter(60, 60_000);

/**
 * Only this site's pages may post: another site could otherwise make its visitors' browsers send beacons here
 * (text/plain needs no CORS preflight) and fill the stats with made-up paths. Browsers send Sec-Fetch-Site and
 * Origin with a beacon; a client that sends neither (old browser, script) is let through, rate-limited.
 */
function sameSite(req: NextRequest) {
  const site = req.headers.get("sec-fetch-site");
  if (site === "same-origin") return true; // the browser vouches for it, even with Origin: null (privacy settings)
  if (site) return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    const host = new URL(origin).host;
    return host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host")) || host === new URL(SITE_URL).host;
  } catch {
    return false; // unparseable Origin ("null"): not one of our pages
  }
}

/** Crawlers, previews, headless browsers and HTTP libraries; most never run the beacon, this drops the rest. */
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|curl|wget|python|httpclient|axios|node-fetch|undici|go-http|java\/|okhttp|facebookexternalhit|embedly|vercel/i;

const done = () => new Response(null, { status: 204 });

/** A short trimmed string, or null; anything else (wrong type, too long) is dropped. */
const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.length <= max ? v.trim() : null);

function parse(body: unknown, visitor: string, country: string | null): TrackedEvent | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const type = b.t === "pageview" || b.t === "leave" ? b.t : null;
  const session = typeof b.sid === "string" && /^[A-Za-z0-9-]{8,64}$/.test(b.sid) ? b.sid : null;
  const path = text(b.p, 512);
  if (!type || !session || !path?.startsWith("/")) return null;
  const device = b.d === "phone" || b.d === "tablet" || b.d === "desktop" ? b.d : null;
  const ms = typeof b.ms === "number" && Number.isFinite(b.ms) ? Math.round(b.ms) : null;
  if (type === "leave" && (ms === null || ms <= 0 || ms > 86_400_000)) return null;
  const ref = text(b.r, 255)?.toLowerCase() ?? null;
  return {
    type,
    session,
    visitor,
    path,
    referrer: ref && /^[a-z0-9.-]+(:\d+)?$/.test(ref) ? ref : null,
    utmSource: text(b.us, 100),
    utmMedium: text(b.um, 100),
    utmCampaign: text(b.uc, 100),
    country,
    device,
    duration: type === "leave" ? ms : null,
  };
}

export async function POST(req: NextRequest) {
  if (!analyticsReady()) return done();
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || BOT.test(ua)) return done();
  if (!sameSite(req)) return done();
  const ip = ipOf(req);
  if (rateLimited(ip)) return done();
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) return done();
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return done();
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return done(); // not JSON: not ours
  }
  const country = text(req.headers.get("x-vercel-ip-country"), 8);
  const event = parse(body, visitorHash(ip, ua), country);
  if (!event) return done();
  after(() => track(event).catch((e) => console.warn(e instanceof Error ? e.message : e)));
  return done();
}
