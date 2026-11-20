/**
 * Polite fetch for collectors: one generic user agent, at most one request per host every
 * DELAY_MS, retries with backoff on 429 and 5xx. No cookies, no logins, public endpoints only.
 */
export const USER_AGENT = process.env.COLLECTOR_USER_AGENT ?? "startup-tracker-research/0.1 (+https://example.com/bot)";
const DELAY_MS = Number(process.env.COLLECTOR_DELAY_MS ?? 1200);
const last = new Map<string, number>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function politeFetch(url: string, init: { headers?: Record<string, string>; userAgent?: string; method?: string; body?: string } = {}): Promise<Response> {
  const host = new URL(url).host;
  for (let attempt = 0; attempt < 4; attempt++) {
    // Reserve the next slot for this host before waiting, so concurrent callers queue instead of colliding.
    const slot = Math.max(Date.now(), (last.get(host) ?? 0) + DELAY_MS);
    last.set(host, slot);
    if (slot > Date.now()) await sleep(slot - Date.now());
    const res = await fetch(url, { method: init.method, body: init.body, signal: AbortSignal.timeout(30_000), headers: { "User-Agent": init.userAgent ?? USER_AGENT, Accept: "application/json, application/xml, text/xml, */*", ...init.headers } });
    if (res.status !== 429 && res.status < 500) return res;
    await sleep(2000 * 2 ** attempt);
  }
  throw new Error(`Gave up on ${url}`);
}

export async function getJson<T>(url: string, init?: Parameters<typeof politeFetch>[1] & { quiet?: boolean }): Promise<T | null> {
  let res: Response;
  try {
    res = await politeFetch(url, init);
  } catch {
    return null;
  }
  if (!res.ok) {
    if (!init?.quiet) console.warn(`  ${res.status} ${url}`);
    return null;
  }
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
