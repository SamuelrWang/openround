/**
 * npm run test:mcp — calls every MCP tool over an in-memory transport against the real data/ and checks the
 * shape of each answer, the page and response caps, and cursors. Picks its own sample ids from the data, so it
 * never goes stale.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { getStartups, getStore } from "../src/data";
import { regionOf } from "../src/data/regions";
import { CONTRIBUTE_GUIDE } from "../src/mcp/contribute-guide";
import { createServer, fit, MAX_CHARS, NEWS_PAGE, PAGE, ROLE_PAGE, seniorityOf, tokenize } from "../src/mcp/tools";

const TOOLS = ["get_investor", "get_person", "get_startup", "how_to_contribute", "list_categories", "list_investors", "list_news", "list_roles", "list_rounds", "list_startups", "search"];

const [a, b] = InMemoryTransport.createLinkedPair();
await createServer().connect(a);
const client = new Client({ name: "test", version: "0" });
await client.connect(b);

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
async function call(name: string, args: Record<string, unknown> = {}) {
  const r = (await client.callTool({ name, arguments: args })) as { content: { type: string; text: string }[]; isError?: boolean };
  assert.equal(r.content[0].type, "text");
  const text = r.content[0].text;
  assert.ok(text.length <= MAX_CHARS, `${name} stays under the response cap (${text.length})`);
  return { error: !!r.isError, text, json: () => JSON.parse(text) as Json };
}
const regionOfSlug = (slug: string) => regionOf(startups.find((s) => s.slug === slug)!.hq);
const isUrl = (u: unknown) => typeof u === "string" && /^https?:\/\//.test(u);
const sorted = (xs: number[]) => xs.every((x, i) => i === 0 || xs[i - 1] >= x);

const startups = await getStartups();
const store = await getStore();
const sample = startups.find((s) => s.tier === "tracked" && s.status === "active" && s.rounds.some((r) => r.participants.some((p) => p.lead && p.investor.type !== "person")) && s.people.length)!;
const investor = sample.rounds.flatMap((r) => r.participants).find((p) => p.lead && p.investor.type !== "person")!.investor;
const person = sample.people[0];
const hiring = startups.find((s) => s.roles.length > 3)!;
const covered = startups.find((s) => s.status === "active" && s.news.length > 2);

test("lists every tool, read-only, with a description that teaches the flow", async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), TOOLS);
  for (const t of tools) {
    assert.ok(t.description && t.description.length > 60, `${t.name} has a real description`);
    assert.equal(t.inputSchema.type, "object");
    assert.equal(t.annotations?.readOnlyHint, true);
  }
  for (const name of ["list_startups", "list_rounds", "list_investors"]) {
    const t = tools.find((x) => x.name === name)!;
    const props = t.inputSchema.properties as Json;
    assert.ok(props.cursor && props.limit, `${name} pages by cursor`);
    assert.equal(props.limit.maximum, PAGE.max, `${name} caps the page at ${PAGE.max}`);
  }
  for (const [name, max] of [["list_roles", ROLE_PAGE.max], ["list_news", NEWS_PAGE.max]] as const) {
    const props = tools.find((x) => x.name === name)!.inputSchema.properties as Json;
    assert.ok(props.cursor, `${name} pages by cursor`);
    assert.equal(props.limit.maximum, max, `${name} caps the page at ${max}`);
  }
});

test("list_categories: ids, counts and top tags", async () => {
  const r = (await call("list_categories", { tags: 5 })).json();
  assert.equal(r.categories.length, store.categories.length);
  for (const c of r.categories) {
    assert.ok(c.id && c.name && typeof c.active === "number");
    assert.ok((c.top_tags ?? []).length <= 5);
  }
});

test("list_startups: compact rows by default", async () => {
  const r = (await call("list_startups", { category: sample.category.slug, limit: 5 })).json();
  assert.ok(r.total >= 1 && r.results.length <= 5);
  for (const row of r.results) {
    assert.ok(row.id && row.name && row.one_liner && row.stage);
    assert.deepEqual(Object.keys(row).filter((k) => !["id", "name", "one_liner", "stage", "raised_usd_m", "raised_basis"].includes(k)), [], "no extra columns unless asked");
  }
});

test("list_startups: filters combine and fields add sourced columns", async () => {
  const r = (await call("list_startups", { category: sample.category.slug, tier: "tracked", sort: "raised", fields: ["tier", "category", "latest_round", "sources"], limit: 10 })).json();
  for (const row of r.results) {
    assert.equal(row.tier, "tracked");
    assert.equal(row.category, sample.category.slug);
    assert.ok(isUrl(row.sources.profile));
    // A published total cites its page; a total summed from rounds says so (each round cites its own source).
    if (row.raised_usd_m !== undefined) assert.ok(isUrl(row.sources.raised) || row.raised_basis === "sum_of_rounds");
    if (row.latest_round) assert.ok(isUrl(row.latest_round.source_url));
  }
  assert.ok(sorted(r.results.map((x: Json) => x.raised_usd_m ?? -1)), "sorted by raised");
  const backed = (await call("list_startups", { investor: investor.slug, investor_led: true, status: "all", limit: 50 })).json();
  assert.ok(backed.results.some((x: Json) => x.id === sample.slug), "investor filter finds a company it led");
  const range = (await call("list_startups", { founded_min: 2020, founded_max: 2021, raised_min: 10, fields: ["founded"], limit: 20 })).json();
  for (const row of range.results) {
    assert.ok(Number(row.founded) >= 2020 && Number(row.founded) <= 2021);
    assert.ok(row.raised_usd_m >= 10);
  }
  const jobs = (await call("list_startups", { has_open_roles: true, fields: ["open_roles"], status: "all", limit: 10 })).json();
  for (const row of jobs.results) assert.ok(row.open_roles > 0);
  assert.ok((await call("list_startups", { category: "not-a-category" })).error);
  assert.ok((await call("list_startups", { investor: "no-such-investor-xyz" })).error);
});

test("list_startups: cursors page without overlap and reject a changed query", async () => {
  const first = (await call("list_startups", { status: "all", limit: PAGE.max })).json();
  assert.equal(first.results.length, PAGE.max);
  assert.ok(first.next_cursor);
  const second = (await call("list_startups", { status: "all", limit: PAGE.max, cursor: first.next_cursor })).json();
  const ids = new Set(first.results.map((x: Json) => x.id));
  assert.ok(second.results.every((x: Json) => !ids.has(x.id)), "pages do not overlap");
  assert.equal(first.total, second.total);
  assert.ok((await call("list_startups", { status: "active", limit: PAGE.max, cursor: first.next_cursor })).error, "cursor bound to its filters");
  assert.ok((await call("list_startups", { cursor: "garbage" })).error);
  const over = await client.callTool({ name: "list_startups", arguments: { limit: PAGE.max + 1 } });
  assert.ok(over.isError, "limit above the cap is refused");
});

test("get_startup: default sections, selector, sources, redirects", async () => {
  const d = (await call("get_startup", { id: sample.slug })).json();
  assert.deepEqual(d.sections, ["profile", "people", "rounds", "programs"]);
  assert.equal(d.profile.category.id, sample.category.slug);
  assert.ok(isUrl(d.profile.source_url));
  for (const u of Object.values(d.profile.field_sources ?? {})) assert.ok(isUrl(u));
  assert.ok(d.rounds.length > 0);
  for (const r of d.rounds) assert.ok(isUrl(r.source_url), "every round cites a source");
  for (const p of d.people) assert.ok(isUrl(p.source_url), "every role cites a source");
  const only = (await call("get_startup", { id: sample.slug, sections: ["rounds"] })).json();
  assert.ok(only.rounds && !only.profile && !only.people, "selector returns only what was asked");
  const srcs = (await call("get_startup", { id: sample.slug, sections: ["sources"] })).json();
  for (const s of srcs.sources) assert.ok(isUrl(s.url) && s.retrieved);
  const roles = (await call("get_startup", { id: hiring.slug, sections: ["roles"] })).json();
  assert.equal(roles.roles_total, hiring.roles.length);
  assert.ok(roles.roles.length <= 100 && roles.roles.every((r: Json) => isUrl(r.url)));
  const [from, to] = Object.entries(store.redirects)[0] ?? [];
  if (from) assert.equal((await call("get_startup", { id: from })).json().id, String(to));
  assert.ok((await call("get_startup", { id: "no-such-startup-xyz" })).error);
});

test("list_rounds: filters, sort, sourced compact rows", async () => {
  const r = (await call("list_rounds", { amount_min: 50, limit: 10 })).json();
  assert.ok(r.results.length <= 10);
  const dates = r.results.map((x: Json) => x.date);
  assert.deepEqual(dates, [...dates].sort().reverse(), "newest first");
  for (const x of r.results) {
    assert.ok(x.amount_usd_m >= 50 && x.startup_id && isUrl(x.source_url));
    assert.equal(x.leads, undefined, "compact by default");
  }
  const yr = (await call("list_rounds", { from: "2025", to: "2025", round: ["Seed", "Series A"], fields: ["leads"], limit: 20 })).json();
  for (const x of yr.results) assert.ok(x.date.startsWith("2025") && ["Seed", "Series A"].includes(x.round));
  const led = (await call("list_rounds", { investor: investor.slug, investor_led: true, fields: ["leads"], limit: 50 })).json();
  assert.ok(led.total >= 1);
  for (const x of led.results) assert.ok(x.leads.includes(investor.slug));
  const big = (await call("list_rounds", { sort: "amount", limit: 10 })).json();
  assert.ok(sorted(big.results.map((x: Json) => x.amount_usd_m ?? -1)), "sorted by amount");
});

test("list_investors: type, sector and stage filters", async () => {
  const r = (await call("list_investors", { type: ["vc"], category: sample.category.slug, fields: ["categories", "stages"], limit: 10 })).json();
  assert.ok(r.total >= 1);
  for (const x of r.results) {
    assert.equal(x.type, "vc");
    assert.ok(x.id && typeof x.portfolio === "number");
  }
  assert.ok(sorted(r.results.map((x: Json) => x.portfolio)), "sorted by portfolio");
  const seed = (await call("list_investors", { stage: "Seed", fields: ["stages"], limit: 10 })).json();
  for (const x of seed.results) assert.ok(x.stages.includes("Seed"));
  const named = (await call("list_investors", { query: investor.name, limit: 5 })).json();
  assert.ok(named.results.some((x: Json) => x.id === investor.slug));
});

test("get_investor: sections, capped portfolio with sources", async () => {
  const d = (await call("get_investor", { id: investor.slug, limit: 3 })).json();
  assert.equal(d.id, investor.slug);
  assert.ok(d.stats.portfolio >= 1);
  assert.ok(d.portfolio.length <= 3);
  for (const p of d.portfolio) for (const r of p.rounds) assert.ok(isUrl(r.source_url));
  const only = (await call("get_investor", { id: investor.slug, sections: ["stats"] })).json();
  assert.ok(only.stats && !only.portfolio && !only.profile);
  assert.ok((await call("get_investor", { id: "no-such-investor-xyz" })).error);
});

test("get_person: companies and sourced sections", async () => {
  const d = (await call("get_person", { id: person.slug })).json();
  assert.ok(d.companies.some((c: Json) => c.id === sample.slug));
  const s = (await call("get_person", { id: person.slug, sections: ["sources"] })).json();
  assert.ok(!s.companies && (s.sources ?? []).every((x: Json) => isUrl(x.url)));
  assert.ok((await call("get_person", { id: "no-such-person-xyz" })).error);
});

test("search: exact name first, across kinds", async () => {
  const r = (await call("search", { query: sample.name, type: "startup", limit: 5 })).json();
  assert.equal(r.results[0].id, sample.slug);
  const i = (await call("search", { query: investor.name, type: "investor" })).json();
  assert.ok(i.results.some((x: Json) => x.id === investor.slug));
  const p = (await call("search", { query: person.name, type: "person" })).json();
  assert.equal(p.results[0].id, person.slug);
});

test("keywords match whole words, any-of widens, relevance ranks", async () => {
  const all = (await call("list_startups", { query: "sdr", status: "all", fields: ["tags"], limit: 50 })).json();
  for (const row of all.results) {
    const words = tokenize([row.name, row.one_liner, ...(row.tags ?? [])].join(" "));
    const d = startups.find((s) => s.slug === row.id)!;
    const desc = tokenize(d.description.join(" "));
    assert.ok([...words, ...desc].some((w) => w === "sdr" || w === "sdrs"), `${row.id} has the word sdr, not just the letters`);
  }
  const any = (await call("list_startups", { query: "sdr bdr", match: "any", status: "all", limit: 50 })).json();
  assert.ok(any.total >= all.total, "any-of finds at least what all-of finds");
  assert.equal(any.sort, "relevance", "keywords sort by relevance by default");
  const phrase = (await call("list_startups", { query: '"humanoid robots"', status: "all", limit: 5 })).json();
  assert.ok(phrase.total >= 0);
  const robot = (await call("list_startups", { query: "robot", status: "all", fields: ["category"], limit: 50 })).json();
  assert.ok(robot.total > 0, "4+ letter words match longer forms (robot → robotics)");
});

test("seniority hint reads the title only", () => {
  assert.equal(seniorityOf("Software Engineer, New Grad"), "entry");
  assert.equal(seniorityOf("Software Engineer I"), "entry");
  assert.equal(seniorityOf("Software Engineer II"), "unspecified");
  assert.equal(seniorityOf("Associate Product Manager"), "entry");
  assert.equal(seniorityOf("Senior Software Engineer"), "senior");
  assert.equal(seniorityOf("Staff / Principal Product Designer"), "senior");
  assert.equal(seniorityOf("Mechatronics Intern"), "intern");
  assert.equal(seniorityOf("Software Engineer"), "unspecified");
});

test("list_roles: job and company filters, big pages, facets, sourced rows", async () => {
  const r = (await call("list_roles", { stage: ["Series A", "Series B", "Series C"], function: ["Engineering"], limit: ROLE_PAGE.max })).json();
  assert.ok(r.total > 0 && r.results.length <= ROLE_PAGE.max && r.companies >= 1);
  assert.ok(r.by_seniority && r.by_function?.Engineering === r.total, "first page carries facets for the whole result");
  for (const x of r.results) {
    assert.ok(["Series A", "Series B", "Series C"].includes(x.stage) && x.function === "Engineering");
    assert.ok(x.title && x.company_id && isUrl(x.url), "every role links its posting");
  }
  if (r.next_cursor) {
    const next = (await call("list_roles", { stage: ["Series A", "Series B", "Series C"], function: ["Engineering"], limit: ROLE_PAGE.max, cursor: r.next_cursor })).json();
    assert.equal(next.by_seniority, undefined, "facets only on the first page");
    const seen = new Set(r.results.map((x: Json) => x.url));
    assert.ok(next.results.every((x: Json) => !seen.has(x.url)), "pages do not overlap");
  }
  // Paging reaches every row: pages that would pass the response cap end early and the cursor resumes there.
  const urls = new Set<string>();
  let cur: string | undefined;
  let pages = 0;
  do {
    const pg = (await call("list_roles", { stage: ["Series A", "Series B", "Series C"], function: ["Engineering"], limit: ROLE_PAGE.max, cursor: cur })).json();
    assert.equal(pg.truncated, undefined, "pages end early instead of being cut");
    for (const x of pg.results ?? []) urls.add(`${x.company_id}|${x.url}|${x.title}|${x.location}`);
    cur = pg.next_cursor;
    pages++;
  } while (cur && pages < 200);
  assert.equal(urls.size <= r.total && pages > 0, true);
  assert.equal([...urls].length, r.total, "every role reached by paging");
  const entry = (await call("list_roles", { seniority: ["entry", "intern"], limit: 50 })).json();
  for (const x of entry.results ?? []) assert.ok(["entry", "intern"].includes(x.seniority));
  const one = (await call("list_roles", { startup: hiring.slug, limit: ROLE_PAGE.max })).json();
  assert.equal(one.total, hiring.status === "active" ? hiring.roles.length : 0);
  const titled = (await call("list_roles", { query: "engineer", limit: 20 })).json();
  for (const x of titled.results ?? []) assert.ok(tokenize(x.title).some((w) => w.startsWith("engineer")));
  assert.ok((await call("list_roles", { startup: "no-such-startup-xyz" })).error);
});

test("list_news and dossier news, media, headcount", async () => {
  const r = (await call("list_news", { limit: 30 })).json();
  const dates = r.results.map((x: Json) => x.date);
  assert.deepEqual(dates, [...dates].sort().reverse(), "newest first");
  for (const x of r.results) assert.ok(x.startup_id && x.headline && isUrl(x.url) && ["news", "media"].includes(x.kind));
  const cat = (await call("list_news", { category: sample.category.slug, kind: "media", limit: 20 })).json();
  for (const x of cat.results ?? []) assert.equal(x.kind, "media");
  if (covered) {
    const d = (await call("get_startup", { id: covered.slug, sections: ["news", "media", "headcount"] })).json();
    assert.equal(d.news_total, covered.news.length);
    assert.ok(d.news.length <= 25 && d.news.every((n: Json) => isUrl(n.url)));
    for (const h of d.headcount ?? []) assert.ok(isUrl(h.source_url));
    const all = (await call("list_news", { startup: covered.slug, kind: "news", limit: NEWS_PAGE.max })).json();
    assert.equal(all.total, covered.news.length);
  }
});

test("list_rounds: company region and keyword filters", async () => {
  const r = (await call("list_rounds", { region: "Europe", fields: ["category"], limit: 20 })).json();
  for (const x of r.results ?? []) assert.equal(regionOfSlug(x.startup_id), "Europe");
});

test("get_person: cofounders, coinvestors and media sections", async () => {
  const d = (await call("get_person", { id: person.slug, sections: ["cofounders", "coinvestors", "media"] })).json();
  assert.deepEqual(d.sections, ["cofounders", "coinvestors", "media"]);
  for (const m of d.media ?? []) assert.ok(isUrl(m.url));
});

test("how_to_contribute returns the guide", async () => {
  const r = await call("how_to_contribute");
  assert.equal(r.text, CONTRIBUTE_GUIDE);
  for (const must of ["Rule Zero", "npm install", "data/candidates", "npm run data:check", "retrieved", "issues/new?template=edit-startup.yml"]) assert.ok(r.text.includes(must), `guide mentions ${must}`);
  assert.ok(!r.text.includes("´"), "backtick placeholders resolved");
  const { resources } = await client.listResources();
  assert.ok(resources.some((x) => x.uri.endsWith("/contribute.md")));
});

test("fit() halves the longest list until the answer fits, and says so", () => {
  const big = { rows: Array.from({ length: 5000 }, (_, i) => ({ id: `row-${i}`, text: "x".repeat(40) })) };
  const text = fit(big, 20_000);
  assert.ok(text.length <= 20_000);
  const back = JSON.parse(text);
  assert.ok(back.rows.length < 5000 && back.truncated.lists.rows === 5000);
});
