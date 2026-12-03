import { resourceMetadata } from "@/paywall/oauth";

/** RFC 9728 protected-resource metadata for /api/mcp (also served at the bare path). Tells MCP clients where to sign in. */
export function GET(req: Request) {
  return Response.json(resourceMetadata(new URL(req.url).origin), { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=3600" } });
}
export function OPTIONS() {
  return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "*" } });
}
