import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createServer } from "@/mcp/tools";
import { blockedResult, blockMessage, failOpenAllowed, keyFrom, lowNote, STORE_DOWN, toolCalls, withNote } from "@/paywall/gate";
import { challenge } from "@/paywall/oauth";
import { meter, paywallOn, type Meter } from "@/paywall/server";

/**
 * The read-only MCP server: streamable HTTP, stateless (no sessions), JSON responses. A per-IP rate limit keeps
 * one client from hogging it. Tools live in src/mcp/tools.ts. With MCP_PAYWALL=on every tool call needs an
 * account key and is metered (src/paywall: 75 free calls on day one, then 25 a day, or unlimited with a subscription).
 * Without a key every request answers 401 with WWW-Authenticate, so MCP clients start OAuth (src/paywall/oauth.ts:
 * browser sign-in, the token is a key); a key that is revoked or unknown also answers 401 so the client signs in again.
 */

/** Requests per IP per window. In memory, so per server instance: a soft guard, not a quota. */
const LIMIT = 120;
const WINDOW_MS = 60_000;
const hits = new Map<string, { start: number; count: number }>();

function rateLimited(ip: string) {
  const now = Date.now();
  if (hits.size > 10_000) for (const [k, v] of hits) if (now - v.start > WINDOW_MS) hits.delete(k);
  const e = hits.get(ip);
  if (!e || now - e.start > WINDOW_MS) {
    hits.set(ip, { start: now, count: 1 });
    return 0;
  }
  e.count++;
  return e.count > LIMIT ? Math.ceil((e.start + WINDOW_MS - now) / 1000) : 0;
}

const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";

/** Public, read-only: any origin may call it (browser-based MCP clients need CORS). */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, X-API-Key, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version, WWW-Authenticate",
};

const rpcError = (status: number, code: number, message: string, headers: Record<string, string> = {}) =>
  Response.json({ jsonrpc: "2.0", error: { code, message }, id: null }, { status, headers: { ...CORS, ...headers } });

/** 401 that starts (or restarts) MCP OAuth in the client. */
const unauthorized = (req: Request, message: string, invalid = false) =>
  rpcError(401, -32001, message, { "WWW-Authenticate": challenge(new URL(req.url).origin, invalid ? "invalid_token" : undefined) });

export async function POST(req: Request) {
  const wait = rateLimited(ipOf(req));
  if (wait) return rpcError(429, -32000, `Rate limit: ${LIMIT} requests per minute. Retry in ${wait}s.`, { "Retry-After": String(wait) });

  // Metering: read the body once, decide, then hand the transport a fresh request with the same body.
  let note: string | null = null;
  if (paywallOn()) {
    const raw = await req.text();
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return rpcError(400, -32700, "Parse error");
    }
    const key = keyFrom(req);
    if (!key) return unauthorized(req, blockMessage("", null)!);
    if (key === "invalid") return unauthorized(req, blockMessage("invalid", null)!, true);
    const calls = toolCalls(body);
    if (calls.length) {
      if (Array.isArray(body)) return rpcError(400, -32600, "Batched tool calls are not supported. Send one tools/call per request.");
      let m: Meter | null = null;
      try {
        m = await meter(key);
      } catch (e) {
        // Metering store unreachable: serve a small budget per key (the data is public anyway), then refuse.
        console.error(e);
        if (!failOpenAllowed(key)) return Response.json(blockedResult(calls[0].id, STORE_DOWN), { headers: CORS });
      }
      if (m?.status === "invalid") return unauthorized(req, blockMessage(key, m)!, true);
      const blocked = blockMessage(key, m);
      if (blocked) return Response.json(blockedResult(calls[0].id, blocked), { headers: CORS });
      note = lowNote(m);
    }
    req = new Request(req.url, { method: "POST", headers: req.headers, body: raw });
  }

  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  const server = createServer();
  await server.connect(transport);
  try {
    const res = await transport.handleRequest(req);
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
    if (note && res.status === 200 && headers.get("content-type")?.includes("application/json")) {
      headers.delete("content-length");
      return new Response(JSON.stringify(withNote(await res.json(), note)), { status: 200, headers });
    }
    return new Response(res.body, { status: res.status, headers });
  } finally {
    // JSON responses are complete once handleRequest returns.
    await server.close();
  }
}

/** Stateless server: no server-initiated stream to open, no session to end. */
export async function GET() {
  return rpcError(405, -32000, "Method not allowed. POST JSON-RPC to this endpoint.", { Allow: "POST, OPTIONS" });
}
export const DELETE = GET;

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
