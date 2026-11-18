/**
 * npm run test:mcp — calls every MCP tool over an in-memory transport against the real data/ and checks
 * the shape of each answer. Picks its own sample slugs from the data, so it never goes stale.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { getStartups, getStore } from "../src/data";
import { createServer } from "../src/mcp/tools";

const TOOLS = ["get_investor", "get_person", "get_startup", "list_categories", "list_category", "recent_rounds", "search"];

async function connect() {
  const [a, b] = InMemoryTransport.createLinkedPair();
  await createServer().connect(a);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(b);
  return client;
}
const client = await connect();

async function call(name: string, args: Record<string, unknown> = {}) {
  const r = (await client.callTool({ name, arguments: args })) as { content: { type: string; text: string }[]; isError?: boolean };
  assert.equal(r.content[0].type, "text");
  return { error: !!r.isError, text: r.content[0].text, json: () => JSON.parse(r.content[0].text) };
}
const isUrl = (u: unknown) => typeof u === "string" && /^https?:\/\//.test(u);

const startups = await getStartups();
const store = await getStore();
const sample = startups.find((s) => s.tier === "tracked" && s.rounds.some((r) => r.participants.length) && s.people.length)!;
const investor = sample.rounds.flatMap((r) => r.participants).find((p) => p.investor.type !== "person")!.investor;
const person = sample.people[0];

test("lists the seven tools, all read-only", async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), TOOLS);
  for (const t of tools) {
    assert.ok(t.description && t.description.length > 30, `${t.name} has a description`);
    assert.equal(t.inputSchema.type, "object");
    assert.equal(t.annotations?.readOnlyHint, true);
  }
});

test("search finds a startup by exact name first", async () => {
  const r = (await call("search", { query: sample.name, type: "startup", limit: 5 })).json();
  assert.equal(r.results[0].slug, sample.slug);
  assert.ok(r.results.length <= 5);
  assert.ok(isUrl(r.results[0].url));
});

test("search spans startups, investors and people", async () => {
  const r = (await call("search", { query: investor.name, limit: 25 })).json();
  assert.ok(r.results.some((x: { type: string; slug: string }) => x.type === "investor" && x.slug === investor.slug));
  const p = (await call("search", { query: person.name, type: "person" })).json();
  assert.equal(p.results[0].slug, person.slug);
});

test("get_startup returns a sourced dossier", async () => {
  const d = (await call("get_startup", { slug: sample.slug })).json();
  assert.equal(d.slug, sample.slug);
  assert.equal(d.category.slug, sample.category.slug);
  assert.ok(isUrl(d.source_url));
  assert.ok(d.rounds.length > 0);
  for (const r of d.rounds) assert.ok(isUrl(r.source_url), "every round cites a source");
  for (const p of d.people) assert.ok(isUrl(p.source_url), "every role cites a source");
  for (const s of d.sources) assert.ok(isUrl(s.url));
  for (const u of Object.values(d.field_sources ?? {})) assert.ok(isUrl(u));
});

test("get_startup follows renamed slugs and reports unknown ones", async () => {
  const [from, to] = Object.entries(store.redirects)[0] ?? [];
  if (from) assert.equal((await call("get_startup", { slug: from })).json().slug, String(to));
  const miss = await call("get_startup", { slug: "no-such-startup-xyz" });
  assert.ok(miss.error);
});

test("list_category filters, sorts and pages", async () => {
  const r = (await call("list_category", { category: sample.category.slug, tier: "tracked", sort: "raised", limit: 5 })).json();
  assert.equal(r.category.slug, sample.category.slug);
  assert.ok(r.results.length <= 5 && r.total >= r.results.length);
  for (const x of r.results) assert.equal(x.tier, "tracked");
  const raised = r.results.map((x: { total_raised_usd_m?: number }) => x.total_raised_usd_m ?? 0);
  assert.deepEqual(raised, [...raised].sort((a, b) => b - a));
  const next = (await call("list_category", { category: sample.category.slug, tier: "tracked", sort: "raised", limit: 5, offset: 5 })).json();
  if (next.results.length) assert.notEqual(next.results[0].slug, r.results[0].slug);
  assert.ok((await call("list_category", { category: "not-a-category" })).error);
});

test("list_categories counts every category", async () => {
  const r = (await call("list_categories")).json();
  assert.equal(r.categories.length, store.categories.length);
  assert.ok(r.categories.every((c: { slug: string; active?: number }) => c.slug && (c.active ?? 0) >= 0));
});

test("recent_rounds is newest first, filtered and capped", async () => {
  const r = (await call("recent_rounds", { min_amount_usd_m: 50, limit: 10 })).json();
  assert.ok(r.results.length <= 10);
  const dates = r.results.map((x: { date: string }) => x.date);
  assert.deepEqual(dates, [...dates].sort().reverse());
  for (const x of r.results) {
    assert.ok(x.amount_usd_m >= 50);
    assert.ok(isUrl(x.source_url));
    assert.ok(x.startup.slug);
  }
  const yr = (await call("recent_rounds", { from: "2025", to: "2025", limit: 5 })).json();
  for (const x of yr.results) assert.ok(x.date.startsWith("2025"));
});

test("get_investor computes a portfolio", async () => {
  const d = (await call("get_investor", { slug: investor.slug, portfolio_limit: 5 })).json();
  assert.equal(d.slug, investor.slug);
  assert.ok(d.portfolio_total >= 1);
  assert.ok(d.portfolio.length <= 5);
  for (const p of d.portfolio) for (const r of p.rounds) assert.ok(isUrl(r.source_url));
  assert.ok((await call("get_investor", { slug: "no-such-investor-xyz" })).error);
});

test("get_person returns companies and sources", async () => {
  const d = (await call("get_person", { slug: person.slug })).json();
  assert.equal(d.slug, person.slug);
  assert.ok(d.companies.some((c: { slug: string }) => c.slug === sample.slug));
  assert.ok((await call("get_person", { slug: "no-such-person-xyz" })).error);
});

test("outputs stay small", async () => {
  for (const [name, args] of [["search", { query: "a", limit: 25 }], ["list_category", { category: sample.category.slug, limit: 50 }], ["recent_rounds", { limit: 100 }]] as const)
    assert.ok((await call(name, args)).text.length < 120_000, `${name} under 120 kB`);
});
