/**
 * MCP OAuth (Samuel 2026-12-03): MCP clients (Claude, Claude Code, Cursor, VS Code…) that get a 401 from /api/mcp
 * discover this authorization server, register, open the browser to /oauth/authorize, the user signs in with
 * GitHub or Google (the same accounts as /profile) and allows the app, and the client trades the code for an
 * access token. The token is an Openround key (`ork_…`, one per app), so metering and billing are unchanged.
 *
 * Stateless: client ids and codes are signed tokens (seal/unseal), so there is no client table. PKCE (S256) is
 * required, public clients only (no client secrets), no refresh tokens (keys do not expire; Disconnect revokes).
 * Specs: MCP authorization, RFC 9728 (protected resource), RFC 8414 (server metadata), RFC 7591 (registration),
 * RFC 7636 (PKCE), RFC 8252 (loopback redirects).
 */
import { createHash } from "node:crypto";
import { seal, unseal } from "./server";

export const SCOPE = "mcp";
const CLIENT_TTL = 10 * 365 * 86400; // client ids live as long as the app's config does
const CODE_TTL = 300;

export const mcpResource = (origin: string) => `${origin}/api/mcp`;

/** This site's origin as the browser sees it (consent page and approve must agree). */
export function requestOrigin(h: Headers) {
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? "http" : "https");
  return `${proto.split(",")[0]}://${host.split(",")[0]}`;
}

export function resourceMetadata(origin: string) {
  return { resource: mcpResource(origin), authorization_servers: [origin], bearer_methods_supported: ["header"], scopes_supported: [SCOPE], resource_name: "Openround", resource_documentation: `${origin}/profile` };
}

export function serverMetadata(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [SCOPE],
    service_documentation: `${origin}/profile`,
    authorization_response_iss_parameter_supported: true,
  };
}

/** `WWW-Authenticate` for a 401 from the MCP endpoint, pointing clients at the resource metadata. */
export const challenge = (origin: string, error?: "invalid_token") =>
  `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/api/mcp"${error ? `, error="${error}"` : ""}, scope="${SCOPE}"`;

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const BAD_SCHEMES = new Set(["javascript:", "data:", "file:", "vbscript:", "blob:", "about:"]);

/** Allowed redirect URIs: https anywhere, http only on loopback, or an app's own scheme (cursor://, vscode://…). */
export function redirectAllowed(uri: string) {
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    return false;
  }
  if (u.hash || BAD_SCHEMES.has(u.protocol)) return false;
  if (u.protocol === "https:") return true;
  if (u.protocol === "http:") return LOOPBACK.has(u.hostname);
  return /^[a-z][a-z0-9+.-]*:$/.test(u.protocol);
}

/** RFC 8252: loopback redirects match on everything but the port (native apps pick a free port at run time). */
export function redirectMatches(registered: string, given: string) {
  if (registered === given) return true;
  try {
    const a = new URL(registered);
    const b = new URL(given);
    return a.protocol === "http:" && LOOPBACK.has(a.hostname) && a.hostname === b.hostname && a.protocol === b.protocol && a.pathname === b.pathname && a.search === b.search;
  } catch {
    return false;
  }
}

export type Client = { n: string; r: string[] };

/** RFC 7591 registration. Returns the response body, or an error for a 400. */
export function register(meta: unknown): { ok: true; body: Record<string, unknown> } | { ok: false; error: string; description: string } {
  const m = (meta ?? {}) as { redirect_uris?: unknown; client_name?: unknown; token_endpoint_auth_method?: unknown; grant_types?: unknown };
  const uris = Array.isArray(m.redirect_uris) ? m.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  if (!uris.length || uris.length > 10) return { ok: false, error: "invalid_redirect_uri", description: "Send 1 to 10 redirect_uris." };
  const bad = uris.find((u) => !redirectAllowed(u));
  if (bad) return { ok: false, error: "invalid_redirect_uri", description: `Not allowed: ${bad} (https, http on loopback, or an app scheme).` };
  if (m.token_endpoint_auth_method && m.token_endpoint_auth_method !== "none") return { ok: false, error: "invalid_client_metadata", description: 'Only public clients: token_endpoint_auth_method "none".' };
  const name = (typeof m.client_name === "string" ? m.client_name : "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60) || "An MCP app";
  const client_id = seal("client", { n: name, r: uris } satisfies Client, CLIENT_TTL);
  return {
    ok: true,
    body: { client_id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: name, redirect_uris: uris, grant_types: ["authorization_code"], response_types: ["code"], token_endpoint_auth_method: "none", scope: SCOPE },
  };
}

export const readClient = (clientId: string | null | undefined) => unseal<Client>("client", clientId);

/** A short label for the client in the keys table and on /profile: its name plus a hash of its id. */
export const clientLabel = (clientId: string, c: Client) => `${c.n} · ${createHash("sha256").update(clientId).digest("hex").slice(0, 8)}`;

export type AuthorizeRequest = { client_id: string; client: Client; redirect_uri: string; state: string | null; code_challenge: string; resource: string | null };

/**
 * Checks an authorization request. Errors are shown on the page, never redirected: registration is open, so a
 * redirect before the user's consent would make this site an open redirector (RFC 9700 §4.11.2).
 */
export function checkAuthorize(q: Record<string, string | undefined>, origin: string): { ok: true; req: AuthorizeRequest } | { ok: false; redirect: false; message: string } {
  const client = readClient(q.client_id);
  if (!client || !q.client_id) return { ok: false, redirect: false, message: "This app is not registered with Openround. Reconnect it from the app." };
  const redirect_uri = q.redirect_uri ?? (client.r.length === 1 ? client.r[0] : "");
  if (!redirect_uri || !client.r.some((r) => redirectMatches(r, redirect_uri))) return { ok: false, redirect: false, message: "The app sent a return address it did not register." };
  const back = (_error: string, description: string) => ({ ok: false as const, redirect: false as const, message: `The app sent a bad sign-in request: ${description}` });
  if (q.response_type !== "code") return back("unsupported_response_type", "Only response_type=code.");
  if (!q.code_challenge || q.code_challenge_method !== "S256") return back("invalid_request", "PKCE with code_challenge_method=S256 is required.");
  if (q.resource && q.resource.replace(/\/$/, "") !== mcpResource(origin)) return back("invalid_target", `Unknown resource; use ${mcpResource(origin)}.`);
  return { ok: true, req: { client_id: q.client_id, client, redirect_uri, state: q.state ?? null, code_challenge: q.code_challenge, resource: q.resource ?? null } };
}

export function withParams(uri: string, params: Record<string, string | null>) {
  const u = new URL(uri);
  for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, v);
  return u.toString();
}

type Code = { a: string; c: string; r: string; ch: string; res: string | null };
export const issueCode = (account: string, r: AuthorizeRequest) => seal("code", { a: account, c: r.client_id, r: r.redirect_uri, ch: r.code_challenge, res: r.resource } satisfies Code, CODE_TTL);

const s256 = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");

/** Checks a token request (authorization_code grant). On success, the account to issue a key for and the client label. */
export function checkTokenRequest(form: URLSearchParams, origin?: string): { ok: true; account: string; label: string } | { ok: false; error: string; description: string } {
  const fail = (error: string, description: string) => ({ ok: false as const, error, description });
  if (form.get("grant_type") !== "authorization_code") return fail("unsupported_grant_type", "Only authorization_code.");
  const code = unseal<Code>("code", form.get("code"));
  if (!code) return fail("invalid_grant", "The code is invalid or expired. Sign in again.");
  const clientId = form.get("client_id") ?? code.c;
  if (clientId !== code.c) return fail("invalid_grant", "The code was issued to another app.");
  const client = readClient(clientId);
  if (!client) return fail("invalid_client", "Unknown client.");
  const redirect = form.get("redirect_uri");
  if (redirect && redirect !== code.r) return fail("invalid_grant", "redirect_uri does not match the authorization request.");
  const resource = form.get("resource")?.replace(/\/$/, "");
  if (resource && (resource !== (code.res ?? resource) || (origin && resource !== mcpResource(origin)))) return fail("invalid_target", "Unknown resource.");
  const verifier = form.get("code_verifier") ?? "";
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || s256(verifier) !== code.ch) return fail("invalid_grant", "PKCE verification failed.");
  return { ok: true, account: code.a, label: clientLabel(clientId, client) };
}
