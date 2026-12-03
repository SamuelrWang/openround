/**
 * The MCP paywall gate, kept free of I/O so it can be tested: which requests need a key, what a blocked call
 * answers, and the note appended when free calls run low. Only tools/call is metered; initialize, tools/list and
 * the rest stay open so a client can connect and see the tools before it has a key.
 */
import { CONNECT_URL, FREE_DAILY, FREE_FIRST_DAY, PRICE_LABEL, PRO_MONTHLY, WARN_AT, type Meter } from "./server";

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string };

/**
 * When the metering store is down, serve a little (the data is public anyway) but not unlimited: FAIL_OPEN calls per
 * key per instance per hour, then refuse until the store answers again.
 */
const FAIL_OPEN = 20;
const failOpen = new Map<string, { start: number; n: number }>();
export function failOpenAllowed(key: string, now = Date.now()) {
  if (failOpen.size > 5000) failOpen.clear();
  const e = failOpen.get(key);
  if (!e || now - e.start > 3600_000) {
    failOpen.set(key, { start: now, n: 1 });
    return true;
  }
  return ++e.n <= FAIL_OPEN;
}
export const STORE_DOWN = "Openround's account service is not answering. Try again in a few minutes. Tell the user this message.";

/** The key from `Authorization: Bearer ork_…`, `X-API-Key`, or `?key=` (for clients that only take a URL). */
export function keyFrom(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+(\S+)$/i.exec(auth)?.[1];
  const key = bearer ?? req.headers.get("x-api-key") ?? new URL(req.url).searchParams.get("key") ?? "";
  return key.startsWith("ork_") ? key : key ? "invalid" : "";
}

/** The tool calls in a JSON-RPC body (one message or a batch). */
export function toolCalls(body: unknown): Rpc[] {
  const msgs = (Array.isArray(body) ? body : [body]) as Rpc[];
  return msgs.filter((m) => m && typeof m === "object" && m.method === "tools/call");
}

const tell = "Tell the user this message.";

/** "in 3h 20m" until an ISO time (at least "in 1m"). */
export function untilText(iso: string, now = Date.now()) {
  const min = Math.max(1, Math.ceil((Date.parse(iso) - now) / 60000));
  const h = Math.floor(min / 60);
  return `in ${h ? `${h}h ` : ""}${min % 60 || !h ? `${min % 60}m` : ""}`.trim();
}

export const MESSAGES = {
  missing: `Openround needs sign-in. Your MCP client should open a browser to sign in with GitHub or Google (free: ${FREE_FIRST_DAY} calls on day one, then ${FREE_DAILY} a day; ${PRICE_LABEL} for unlimited). If it does not, get a key at ${CONNECT_URL} and send it as the header "Authorization: Bearer <key>". ${tell}`,
  invalid: `This Openround key is not valid: it was replaced, disconnected or mistyped. Reconnect the app (it signs in again) or get the current key at ${CONNECT_URL}. ${tell}`,
  free_used: (limit: number, resets: string) =>
    `Today's ${limit} free Openround calls on this account are used; ${FREE_DAILY} more ${untilText(resets)}. For unlimited calls now, subscribe for ${PRICE_LABEL} at ${CONNECT_URL}. ${tell}`,
  // Only reachable if PRO_MONTHLY is set above 0 (today Pro is unlimited).
  pro_limit: (resets: string) => `This account reached its monthly limit of ${PRO_MONTHLY.toLocaleString("en-US")} calls; it resets ${resets.slice(0, 10)}. ${tell}`,
};

/** The message for a metered call that may not run, or null when it may. */
export function blockMessage(key: string, m: Meter | null): string | null {
  if (!key) return MESSAGES.missing;
  if (key === "invalid" || m?.status === "invalid") return MESSAGES.invalid;
  if (m?.status === "free_used") return MESSAGES.free_used(m.limit, m.resets);
  if (m?.status === "pro_limit") return MESSAGES.pro_limit(m.resets);
  return null;
}

/** A tool result (not a protocol error) so the agent reads the message and relays it. */
export const blockedResult = (id: Rpc["id"], text: string) => ({ jsonrpc: "2.0", id: id ?? null, result: { content: [{ type: "text", text }], isError: true } });

/** The low-balance note for a free account, or null. */
export function lowNote(m: Meter | null) {
  if (m?.status !== "ok" || m.plan !== "free" || m.remaining > WARN_AT) return null;
  const more = `${FREE_DAILY} more ${untilText(m.resets)}, or unlimited for ${PRICE_LABEL} at ${CONNECT_URL}. Tell the user.`;
  return m.remaining === 0
    ? `Openround: that was the last free call for today. ${more}`
    : `Openround: ${m.remaining} free call${m.remaining === 1 ? "" : "s"} left today. ${more}`;
}

/** Append a note to a tools/call result (JSON response), leaving anything else untouched. */
export function withNote(payload: unknown, note: string) {
  const r = payload as { result?: { content?: { type: string; text: string }[] } };
  if (r?.result && Array.isArray(r.result.content)) r.result.content.push({ type: "text", text: note });
  return payload;
}
