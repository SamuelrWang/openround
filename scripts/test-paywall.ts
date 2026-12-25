/**
 * npm run test:paywall — the MCP paywall without network: the gate (keys, metering decisions, messages, the
 * low-balance note), Stripe webhook signatures, signed sessions, key-carrying setup snippets, and the real MCP
 * route with MCP_PAYWALL=on (blocked calls never reach the database: no key, or a malformed key).
 */
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { test } from "node:test";

process.env.MCP_PAYWALL = "on";
process.env.SUPABASE_URL = "https://example.invalid";
process.env.SUPABASE_PUBLISHABLE_KEY = "pk_test";
process.env.SUPABASE_SECRET_KEY = "sk_test";
process.env.PAYWALL_SESSION_SECRET = "test-secret";

const gate = await import("../src/paywall/gate");
const server = await import("../src/paywall/server");
const oauth = await import("../src/paywall/oauth");
const { mcpSnippets } = await import("../src/mcp/snippets");
const { POST } = await import("../src/app/api/mcp/route");
const { LITE } = await import("../src/config");

const req = (headers: Record<string, string> = {}, url = "https://x.test/api/mcp") => new Request(url, { headers });

test("keys come from the Authorization header, X-API-Key or ?key=", () => {
  assert.equal(gate.keyFrom(req({ authorization: "Bearer ork_abc" })), "ork_abc");
  assert.equal(gate.keyFrom(req({ "x-api-key": "ork_def" })), "ork_def");
  assert.equal(gate.keyFrom(req({}, "https://x.test/api/mcp?key=ork_ghi")), "ork_ghi");
  assert.equal(gate.keyFrom(req()), "");
  assert.equal(gate.keyFrom(req({ authorization: "Bearer sk_live_nope" })), "invalid", "a non-Openround key is refused without a lookup");
  const k = server.newKey();
  assert.ok(k.key.startsWith("ork_") && k.key.length > 30 && k.prefix === k.key.slice(0, 10));
  assert.equal(k.hash, server.hashKey(k.key));
});

test("only tools/call is metered", () => {
  assert.equal(gate.toolCalls({ jsonrpc: "2.0", id: 1, method: "tools/list" }).length, 0);
  assert.equal(gate.toolCalls({ jsonrpc: "2.0", id: 1, method: "initialize" }).length, 0);
  assert.equal(gate.toolCalls({ jsonrpc: "2.0", id: 2, method: "tools/call", params: {} }).length, 1);
});

test("block messages: missing, invalid, used up, monthly limit; ok passes", () => {
  assert.match(gate.blockMessage("", null)!, /needs sign-in/);
  assert.match(gate.blockMessage("invalid", null)!, /not valid/);
  assert.match(gate.blockMessage("ork_x", { status: "invalid" })!, /not valid/);
  const soon = new Date(Date.now() + 3 * 3600e3 + 20 * 60e3 - 1000).toISOString();
  const used = gate.blockMessage("ork_x", { status: "free_used", plan: "free", used: server.FREE_FIRST_DAY, limit: server.FREE_FIRST_DAY, resets: soon })!;
  assert.match(used, new RegExp(`${server.FREE_FIRST_DAY} free`));
  assert.match(used, new RegExp(`${server.FREE_DAILY} more in 3h 20m`));
  assert.match(gate.blockMessage("ork_x", { status: "pro_limit", plan: "pro", resets: "2027-01-01T00:00:00Z" })!, /resets 2027-01-01/);
  assert.equal(gate.blockMessage("ork_x", { status: "ok", plan: "free", remaining: 3, limit: 25, resets: soon }), null);
  assert.equal(gate.blockMessage("ork_x", null), null, "store unreachable: serve, do not block");
});

test("low-balance note from WARN_AT down, free plan only", () => {
  const free = (remaining: number) => ({ status: "ok" as const, plan: "free" as const, remaining, limit: server.FREE_DAILY, resets: new Date(Date.now() + 90 * 60e3).toISOString() });
  assert.equal(gate.lowNote(free(server.WARN_AT + 1)), null);
  assert.match(gate.lowNote(free(server.WARN_AT))!, new RegExp(`${server.WARN_AT} free calls left today`));
  assert.match(gate.lowNote(free(0))!, /last free call for today/);
  assert.equal(gate.lowNote({ status: "ok", plan: "pro", remaining: 3 }), null);
  const out = gate.withNote({ jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: "{}" }] } }, "note") as { result: { content: { text: string }[] } };
  assert.deepEqual(out.result.content.map((c) => c.text), ["{}", "note"]);
});

test("reset times read as hours and minutes", () => {
  const now = Date.parse("2026-12-01T20:00:00Z");
  assert.equal(gate.untilText("2026-12-02T00:00:00Z", now), "in 4h");
  assert.equal(gate.untilText("2026-12-01T23:05:00Z", now), "in 3h 5m");
  assert.equal(gate.untilText("2026-12-01T20:00:30Z", now), "in 1m");
  assert.equal(gate.untilText("2026-12-01T19:00:00Z", now), "in 1m", "past resets never read as negative");
});

test("sign-in return path stays on this site", () => {
  assert.equal(server.safeNext("/oauth/authorize?a=1"), "/oauth/authorize?a=1");
  for (const bad of ["//evil.com", "/\t/evil.com", "/\n/evil.com", "/\\evil.com", "https://evil.com", "", null]) assert.equal(server.safeNext(bad), null, String(bad));
});

test("metering store down: a small budget per key, then refuse", () => {
  const now = Date.now();
  let ok = 0;
  for (let i = 0; i < 30; i++) if (gate.failOpenAllowed("ork_budget", now)) ok++;
  assert.equal(ok, 20);
  assert.ok(gate.failOpenAllowed("ork_budget", now + 3600_001), "resets after an hour");
});

test("Stripe webhook signatures: valid, tampered, stale", () => {
  const secret = "whsec_test";
  const raw = JSON.stringify({ type: "x" });
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex");
  assert.ok(server.verifyStripe(raw, `t=${t},v1=${sig}`, secret));
  assert.ok(!server.verifyStripe(raw + " ", `t=${t},v1=${sig}`, secret), "body changed");
  assert.ok(!server.verifyStripe(raw, `t=${t - 600},v1=${createHmac("sha256", secret).update(`${t - 600}.${raw}`).digest("hex")}`, secret), "too old");
  assert.ok(!server.verifyStripe(raw, null, secret));
});

test("sessions are signed and expire", () => {
  const v = server.sealSession({ id: "u1", email: "a@b.c" });
  assert.deepEqual(server.openSession(v), { id: "u1", email: "a@b.c" });
  const [body] = v.split(".");
  assert.equal(server.openSession(`${body}.forged`), null);
  const forged = Buffer.from(JSON.stringify({ id: "u2", email: "", exp: Date.now() + 1e9 })).toString("base64url");
  assert.equal(server.openSession(`${forged}.${v.split(".")[1]}`), null, "body swapped under an old signature");
  assert.equal(server.openSession(undefined), null);
});

test("setup snippets carry the key: header where supported, else ?key=", () => {
  const s = Object.fromEntries(mcpSnippets("https://x.test/api/mcp", "openround", "ork_k").map((x) => [x.label, x.code]));
  assert.equal(s.URL, "https://x.test/api/mcp?key=ork_k");
  assert.match(s["Claude Code"], /--header "Authorization: Bearer ork_k"/);
  assert.equal(JSON.parse(s.Cursor).mcpServers.openround.headers.Authorization, "Bearer ork_k");
  assert.ok(JSON.parse(s["Claude Desktop"]).mcpServers.openround.args.includes("https://x.test/api/mcp?key=ork_k"));
  assert.ok(!mcpSnippets("https://x.test/api/mcp")[0].code.includes("key="), "no key, no ?key=");
});

const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("https://x.test/api/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body: JSON.stringify(body) }));

test("lite site: MCP_PAYWALL=on is ignored, no key = 200, never a 401 or OAuth challenge", { skip: !LITE && "full site" }, async () => {
  assert.equal(server.paywallOn(), false);
  const init = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } } };
  const none = await post(init);
  assert.equal(none.status, 200);
  assert.equal(none.headers.get("www-authenticate"), null);
});

test("route with the paywall on: no key or a foreign key = 401 that starts MCP OAuth", { skip: LITE && "lite site has no paywall" }, async () => {
  const init = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } } };
  const none = await post(init);
  assert.equal(none.status, 401, "even the handshake needs sign-in, so clients start OAuth");
  assert.match(none.headers.get("www-authenticate") ?? "", /^Bearer resource_metadata="https:\/\/x\.test\/\.well-known\/oauth-protected-resource\/api\/mcp"/);
  assert.match(((await none.json()) as { error: { message: string } }).error.message, /needs sign-in/);
  const bad = await post(init, { authorization: "Bearer not-ours" });
  assert.equal(bad.status, 401);
  assert.match(bad.headers.get("www-authenticate") ?? "", /error="invalid_token"/);
  const call = { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "list_categories", arguments: {} } };
  const batch = await post([call, call], { authorization: "Bearer ork_x" });
  assert.equal(batch.status, 400, "batched tool calls refused");
});

test("OAuth: metadata, registration, redirect rules", () => {
  const as = oauth.serverMetadata("https://o.test");
  assert.equal(as.token_endpoint, "https://o.test/oauth/token");
  assert.deepEqual(as.code_challenge_methods_supported, ["S256"]);
  assert.equal(oauth.resourceMetadata("https://o.test").resource, "https://o.test/api/mcp");
  for (const ok of ["https://claude.ai/api/mcp/auth_callback", "http://localhost:33418/callback", "http://127.0.0.1/cb", "cursor://anysphere.cursor-mcp/oauth/callback"]) assert.ok(oauth.redirectAllowed(ok), ok);
  for (const no of ["http://evil.test/cb", "javascript:alert(1)", "data:text/html,x", "https://a.test/cb#frag", "not a url"]) assert.ok(!oauth.redirectAllowed(no), no);
  assert.ok(oauth.redirectMatches("http://localhost:1000/cb", "http://localhost:5555/cb"), "loopback port may change");
  assert.ok(!oauth.redirectMatches("http://localhost/cb", "http://localhost/other"));
  assert.ok(!oauth.redirectMatches("https://a.test/cb", "https://a.test/cb2"));
  assert.ok(!oauth.register({ redirect_uris: ["http://evil.test/cb"] }).ok);
  assert.ok(!oauth.register({}).ok);
});

test("OAuth: authorize → code → token with PKCE; tampering fails", () => {
  const origin = "https://o.test";
  const reg = oauth.register({ client_name: "Claude", redirect_uris: ["http://localhost:4000/callback"] });
  assert.ok(reg.ok);
  const client_id = String((reg as { body: Record<string, unknown> }).body.client_id);
  const verifier = "v".repeat(50);
  const code_challenge = createHash("sha256").update(verifier).digest("base64url");
  const q = { client_id, redirect_uri: "http://localhost:4111/callback", response_type: "code", code_challenge, code_challenge_method: "S256", state: "s1", resource: "https://o.test/api/mcp" };
  const a = oauth.checkAuthorize(q, origin);
  assert.ok(a.ok);
  const okReq = (a as { req: Parameters<typeof oauth.issueCode>[1] }).req;
  assert.equal(okReq.client.n, "Claude");
  // Bad cases.
  const bad1 = oauth.checkAuthorize({ ...q, redirect_uri: "https://evil.test/cb" }, origin);
  assert.ok(!bad1.ok && !bad1.redirect, "unregistered redirect: shown on the page, never redirected to");
  const bad2 = oauth.checkAuthorize({ ...q, code_challenge_method: "plain" }, origin);
  assert.ok(!bad2.ok && !bad2.redirect && /PKCE/.test(bad2.message), "bad request: shown on the page, never redirected (no open redirect)");
  assert.ok(!oauth.checkAuthorize({ ...q, client_id: client_id + "x" }, origin).ok, "forged client id");
  assert.ok(!oauth.checkAuthorize({ ...q, resource: "https://other.test/api/mcp" }, origin).ok);
  // Token exchange.
  const code = oauth.issueCode("acct-1", okReq);
  const form = (o: Record<string, string>) => new URLSearchParams({ grant_type: "authorization_code", code, client_id, redirect_uri: okReq.redirect_uri, code_verifier: verifier, ...o });
  const t = oauth.checkTokenRequest(form({}));
  assert.ok(t.ok && t.account === "acct-1" && t.label.startsWith("Claude · "));
  assert.ok(!oauth.checkTokenRequest(form({ code_verifier: "w".repeat(50) })).ok, "wrong PKCE verifier");
  assert.ok(!oauth.checkTokenRequest(form({ redirect_uri: "http://localhost:9/other" })).ok, "redirect mismatch");
  assert.ok(!oauth.checkTokenRequest(form({ code: code.slice(0, -2) + "xx" })).ok, "tampered code");
  assert.ok(!oauth.checkTokenRequest(form({ grant_type: "client_credentials" })).ok);
  const other = String((oauth.register({ client_name: "Other", redirect_uris: ["http://localhost/cb"] }) as unknown as { body: Record<string, unknown> }).body.client_id);
  assert.ok(!oauth.checkTokenRequest(form({ client_id: other })).ok, "code issued to another client");
  assert.equal(server.openSession(code), null, "a code is never a session");
  assert.equal(server.openSession(client_id), null, "a client id is never a session");
});
