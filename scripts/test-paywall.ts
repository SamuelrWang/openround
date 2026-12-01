/**
 * npm run test:paywall — the MCP paywall without network: the gate (keys, metering decisions, messages, the
 * low-balance note), Stripe webhook signatures, signed sessions, key-carrying setup snippets, and the real MCP
 * route with MCP_PAYWALL=on (blocked calls never reach the database: no key, or a malformed key).
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";

process.env.MCP_PAYWALL = "on";
process.env.SUPABASE_URL = "https://example.invalid";
process.env.SUPABASE_PUBLISHABLE_KEY = "pk_test";
process.env.SUPABASE_SECRET_KEY = "sk_test";
process.env.PAYWALL_SESSION_SECRET = "test-secret";

const gate = await import("../src/paywall/gate");
const server = await import("../src/paywall/server");
const { mcpSnippets } = await import("../src/mcp/snippets");
const { POST } = await import("../src/app/api/mcp/route");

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
  assert.match(gate.blockMessage("", null)!, /needs a key/);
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

test("route with the paywall on: handshake and tools/list open, tool calls need a key", async () => {
  const init = await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } } });
  assert.equal(init.status, 200);
  const list = await post({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  const tools = (await list.json()) as { result: { tools: unknown[] } };
  assert.ok(tools.result.tools.length > 5, "tools/list needs no key");
  const call = { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "list_categories", arguments: {} } };
  const none = (await (await post(call)).json()) as { id: number; result: { isError: boolean; content: { text: string }[] } };
  assert.equal(none.id, 3);
  assert.ok(none.result.isError && /needs a key/.test(none.result.content[0].text), "no key: a readable tool error with the sign-up link");
  const bad = (await (await post(call, { authorization: "Bearer not-ours" })).json()) as { result: { content: { text: string }[] } };
  assert.match(bad.result.content[0].text, /not valid/);
  const batch = await post([call, call]);
  assert.equal(batch.status, 400, "batched tool calls refused");
});
