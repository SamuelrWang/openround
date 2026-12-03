import { register } from "@/paywall/oauth";
import { accountsReady } from "@/paywall/server";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Protocol-Version" };

/** RFC 7591 dynamic client registration for MCP clients. Stateless: the client id is a signed token. */
export async function POST(req: Request) {
  if (!accountsReady()) return Response.json({ error: "temporarily_unavailable", error_description: "Accounts are not open yet." }, { status: 503, headers: CORS });
  let meta: unknown;
  try {
    meta = await req.json();
  } catch {
    return Response.json({ error: "invalid_client_metadata", error_description: "Send JSON." }, { status: 400, headers: CORS });
  }
  const r = register(meta);
  if (!r.ok) return Response.json({ error: r.error, error_description: r.description }, { status: 400, headers: CORS });
  return Response.json(r.body, { status: 201, headers: { ...CORS, "Cache-Control": "no-store" } });
}
export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
