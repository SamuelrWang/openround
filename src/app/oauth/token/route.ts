import { checkTokenRequest, requestOrigin, SCOPE } from "@/paywall/oauth";
import { accountsReady, createOAuthKey } from "@/paywall/server";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Protocol-Version" };
const NO_STORE = { ...CORS, "Cache-Control": "no-store", Pragma: "no-cache" };

/** OAuth token endpoint: code + PKCE verifier → an Openround key for this app (the access token). */
export async function POST(req: Request) {
  if (!accountsReady()) return Response.json({ error: "temporarily_unavailable" }, { status: 503, headers: NO_STORE });
  const type = req.headers.get("content-type") ?? "";
  let form: URLSearchParams;
  try {
    form = type.includes("application/json") ? new URLSearchParams(Object.entries((await req.json()) as Record<string, string>)) : new URLSearchParams(await req.text());
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400, headers: NO_STORE });
  }
  const r = checkTokenRequest(form, requestOrigin(req.headers));
  if (!r.ok) return Response.json({ error: r.error, error_description: r.description }, { status: r.error === "invalid_client" ? 401 : 400, headers: NO_STORE });
  try {
    const k = await createOAuthKey(r.account, r.label);
    return Response.json({ access_token: k.key, token_type: "Bearer", scope: SCOPE }, { headers: NO_STORE });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "server_error" }, { status: 500, headers: NO_STORE });
  }
}
export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
