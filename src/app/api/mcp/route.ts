import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createServer } from "@/mcp/tools";

/**
 * The read-only MCP server: streamable HTTP, stateless (no sessions), JSON responses. Public data, so no
 * auth; a per-IP rate limit keeps one client from hogging it. Tools live in src/mcp/tools.ts.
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
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version",
};

const rpcError = (status: number, code: number, message: string, headers: Record<string, string> = {}) =>
  Response.json({ jsonrpc: "2.0", error: { code, message }, id: null }, { status, headers: { ...CORS, ...headers } });

export async function POST(req: Request) {
  const wait = rateLimited(ipOf(req));
  if (wait) return rpcError(429, -32000, `Rate limit: ${LIMIT} requests per minute. Retry in ${wait}s.`, { "Retry-After": String(wait) });

  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  const server = createServer();
  await server.connect(transport);
  try {
    const res = await transport.handleRequest(req);
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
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
