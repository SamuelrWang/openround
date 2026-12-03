import { serverMetadata } from "@/paywall/oauth";

/** RFC 8414 authorization-server metadata (MCP OAuth). */
export function GET(req: Request) {
  return Response.json(serverMetadata(new URL(req.url).origin), { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=3600" } });
}
export function OPTIONS() {
  return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "*" } });
}
