/**
 * The MCP server's tools: read-only queries over the same data snapshot the pages use (src/data). No
 * database: data/ YAML is the source of truth, loaded once per process. data/archive is never loaded.
 *
 * Outputs are compact JSON: empty fields are dropped (missing = unknown), money is US$ millions, and every
 * fact carries the URL of the source it came from. Result sizes are capped.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { MCP_NAME, SITE_NAME, SITE_URL } from "@/config";
import { byRank, getCategories, getInvestor, getPeople, getPerson, getStartups, getStore, INVESTOR_LABEL, redirectFor, type Deal, type FundingRound, type Investor, type Source, type Startup } from "@/data";
import { REGIONS, regionOf } from "@/data/regions";
import { STARTUP_STAGES } from "@/data/schema";

const page = (path: string) => `${SITE_URL}${path}`;

/** Drop "", null, undefined, [] and {} recursively, so absent facts cost no tokens. */
export function compact<T>(v: T): T {
  if (Array.isArray(v)) return v.map(compact).filter(keep) as T;
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      const c = compact(x);
      if (keep(c)) out[k] = c;
    }
    return out as T;
  }
  return v;
}
function keep(v: unknown) {
  if (v === "" || v === null || v === undefined) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") return Object.keys(v as object).length > 0;
  return true;
}

const src = (s: Source) => ({ url: s.url, title: s.title, publisher: s.publisher, published: s.published, retrieved: s.retrieved });
const ref = (i: Investor) => ({ slug: i.slug, name: i.name, type: i.type === "person" ? "person" : i.type });

function roundOut(r: FundingRound) {
  return {
    round: r.round,
    date: r.date,
    amount_usd_m: r.amount,
    valuation_usd_m: r.valuation,
    valuation_basis: r.basis,
    leads: r.participants.filter((p) => p.lead).map((p) => ref(p.investor)),
    investors: r.participants.filter((p) => !p.lead).map((p) => ref(p.investor)),
    confidence: r.confidence,
    source_url: r.source.url,
  };
}

/** One line per startup in lists. */
function startupRow(s: Startup) {
  const r = s.rounds[0];
  return {
    slug: s.slug,
    name: s.name,
    one_liner: s.oneLiner,
    category: s.category.slug,
    stage: s.stage,
    tier: s.tier,
    status: s.status,
    hq: s.hq,
    total_raised_usd_m: s.raised,
    valuation_usd_m: s.valuation,
    latest_round: r ? { round: r.round, date: r.date, amount_usd_m: r.amount, source_url: r.source.url } : null,
    website: s.links.website,
    url: page(`/s/${s.slug}`),
  };
}

// ---------- search ----------

type Hit = { type: "startup" | "investor" | "person"; slug: string; name: string; sub: string; extra: Record<string, unknown>; hay: string; boost: number };
let hitCache: { key: unknown; hits: Hit[] } | null = null;

async function hits(): Promise<Hit[]> {
  const store = await getStore();
  if (hitCache?.key === store) return hitCache.hits;
  const [startups, people] = await Promise.all([getStartups(), getPeople()]);
  const out: Hit[] = [];
  for (const s of startups)
    out.push({ type: "startup", slug: s.slug, name: s.name, sub: s.oneLiner, extra: { category: s.category.slug, stage: s.stage, tier: s.tier, status: s.status }, hay: [s.name, s.oneLiner, s.category.name, ...s.tags].join(" ").toLowerCase(), boost: (s.tier === "tracked" ? 2 : 0) + (s.status === "active" ? 1 : 0) });
  for (const i of store.investors)
    out.push({ type: "investor", slug: i.id, name: i.name, sub: INVESTOR_LABEL[i.type], extra: { investor_type: i.type, hq: i.hq ?? "" }, hay: [i.name, i.type, i.hq ?? ""].join(" ").toLowerCase(), boost: i.reputation_tier ? 4 - i.reputation_tier : 0 });
  for (const p of people)
    out.push({ type: "person", slug: p.slug, name: p.name, sub: p.headline, extra: { companies: p.companies.map((c) => c.startup.slug).slice(0, 5) }, hay: [p.name, p.headline, ...p.companies.map((c) => c.startup.name)].join(" ").toLowerCase(), boost: 0 });
  hitCache = { key: store, hits: out };
  return out;
}

function score(h: Hit, q: string, words: string[]) {
  const n = h.name.toLowerCase();
  let s = 0;
  if (n === q) s = 100;
  else if (n.startsWith(q)) s = 80;
  else if (n.split(/[\s.\-]+/).some((w) => w.startsWith(q))) s = 65;
  else if (n.includes(q)) s = 55;
  else if (words.every((w) => h.hay.includes(w))) s = 25 + (words.some((w) => n.includes(w)) ? 10 : 0);
  return s ? s + h.boost : 0;
}

export async function search(args: { query: string; type?: "startup" | "investor" | "person" | "any"; limit?: number }) {
  const q = args.query.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  const type = args.type ?? "any";
  const limit = Math.min(args.limit ?? 10, 25);
  const ranked = (await hits())
    .filter((h) => type === "any" || h.type === type)
    .map((h) => ({ h, s: score(h, q, words) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.h.name.localeCompare(b.h.name));
  const path = { startup: "/s/", investor: "/investors/", person: "/people/" } as const;
  return {
    query: args.query,
    total: ranked.length,
    results: ranked.slice(0, limit).map(({ h }) => ({ type: h.type, slug: h.slug, name: h.name, sub: h.sub, ...h.extra, url: page(path[h.type] + h.slug) })),
  };
}

// ---------- startups ----------

export async function getStartupDossier(args: { slug: string }) {
  let slug = args.slug.trim().toLowerCase();
  const startups = await getStartups();
  let s = startups.find((x) => x.slug === slug);
  if (!s) {
    const to = await redirectFor(slug);
    if (to) {
      slug = to;
      s = startups.find((x) => x.slug === slug);
    }
  }
  if (!s) return null;
  const doc = (await getStore()).startups.find((d) => d.id === s.slug)!;
  const urlOf = (key: string) => doc.sources[key]?.url ?? "";
  const fieldSources = Object.fromEntries(Object.entries(doc.field_sources ?? {}).map(([field, key]) => [field, urlOf(key)]));
  const roleSource = new Map(doc.people.map((p) => [p.person, urlOf(p.source)]));
  const programSource = new Map(doc.programs.map((p) => [p.program, urlOf(p.source)]));
  const head = s.headcount.at(-1);
  return {
    slug: s.slug,
    name: s.name,
    url: page(`/s/${s.slug}`),
    tier: s.tier,
    status: s.status,
    one_liner: s.oneLiner,
    description: s.description.join("\n\n"),
    category: { slug: s.category.slug, name: s.category.name },
    tags: s.tags,
    founded: s.founded,
    founded_basis: doc.founded_basis,
    hq: s.hq,
    region: s.hq ? regionOf(s.hq) : "",
    stage: s.stage,
    total_raised_usd_m: s.raised,
    valuation_usd_m: s.valuation,
    /** Profile facts cite `source_url` unless a field has its own entry in `field_sources`. */
    source_url: urlOf(doc.source),
    field_sources: fieldSources,
    links: { ...s.links, other: s.links.other },
    people: s.people.map((p) => ({ slug: p.slug, name: p.name, role: p.role, founder: p.founder, source_url: roleSource.get(p.slug) })),
    rounds: s.rounds.map(roundOut),
    programs: s.programs.map((p) => ({ slug: p.investor.slug, name: p.investor.name, batch: p.batch, year: p.year, source_url: programSource.get(p.investor.slug) })),
    exit: s.exit ? { date: s.exit.date, note: s.exit.note, source_url: s.exit.source.url } : null,
    headcount: head ? { date: head.date, count: head.count, source_url: head.source.url } : null,
    open_roles: s.roles.length,
    /** Open roles per job function (role index in src/data/role-category.ts). */
    open_roles_by_function: s.roles.reduce<Record<string, number>>((a, r) => ((a[r.category] = (a[r.category] ?? 0) + 1), a), {}),
    found_via: s.foundVia,
    sources: s.sources.map(src),
    last_verified: s.lastVerified,
  };
}

const SORTS = ["rank", "raised", "latest_round", "valuation", "name", "founded"] as const;

export async function listCategory(args: {
  category: string;
  stage?: (typeof STARTUP_STAGES)[number];
  region?: (typeof REGIONS)[number];
  tier?: "tracked" | "discovered";
  status?: "active" | "exited" | "all";
  tag?: string;
  sort?: (typeof SORTS)[number];
  limit?: number;
  offset?: number;
}) {
  const categories = await getCategories();
  const cat = categories.find((c) => c.slug === args.category);
  if (!cat) return { error: `Unknown category "${args.category}". Valid: ${categories.map((c) => c.slug).join(", ")}` };
  const status = args.status ?? "active";
  const tag = args.tag?.toLowerCase();
  let list = (await getStartups()).filter(
    (s) =>
      s.category.slug === cat.slug &&
      (status === "all" || (status === "active" ? s.status === "active" : s.status !== "active")) &&
      (!args.stage || s.stage === args.stage) &&
      (!args.tier || s.tier === args.tier) &&
      (!args.region || regionOf(s.hq) === args.region) &&
      (!tag || s.tags.includes(tag)),
  );
  const sort = args.sort ?? "rank";
  const latest = (s: Startup) => s.rounds[0]?.date ?? "";
  list = [...list].sort(
    sort === "raised" ? (a, b) => (b.raised ?? -1) - (a.raised ?? -1) || byRank(a, b)
    : sort === "latest_round" ? (a, b) => latest(b).localeCompare(latest(a)) || byRank(a, b)
    : sort === "valuation" ? (a, b) => (b.valuation ?? -1) - (a.valuation ?? -1) || byRank(a, b)
    : sort === "name" ? (a, b) => a.name.localeCompare(b.name)
    : sort === "founded" ? (a, b) => (b.founded || "0").localeCompare(a.founded || "0") || byRank(a, b)
    : byRank,
  );
  const limit = Math.min(args.limit ?? 20, 50);
  const offset = Math.max(args.offset ?? 0, 0);
  return { category: { slug: cat.slug, name: cat.name, label: cat.label }, total: list.length, offset, limit, sort, results: list.slice(offset, offset + limit).map(startupRow) };
}

export async function listCategories() {
  const [categories, startups] = await Promise.all([getCategories(), getStartups()]);
  return {
    categories: categories.map((c) => {
      const inCat = startups.filter((s) => s.category.slug === c.slug && s.status === "active");
      return { slug: c.slug, name: c.name, label: c.label, active: inCat.length, tracked: inCat.filter((s) => s.tier === "tracked").length, url: page(`/c/${c.slug}`) };
    }),
  };
}

export async function recentRounds(args: { from?: string; to?: string; category?: string; min_amount_usd_m?: number; round?: string; limit?: number }) {
  const limit = Math.min(args.limit ?? 25, 100);
  // Dates are YYYY, YYYY-MM or YYYY-MM-DD; compare as strings, with `to` inclusive of its whole period.
  const to = args.to ? args.to + "￿" : "";
  const rows = (await getStartups())
    .filter((s) => !args.category || s.category.slug === args.category)
    .flatMap((s) => s.rounds.map((r) => ({ s, r })))
    .filter(({ r }) => (!args.from || r.date >= args.from) && (!to || r.date <= to) && (args.min_amount_usd_m === undefined || (r.amount ?? -1) >= args.min_amount_usd_m) && (!args.round || r.round.toLowerCase() === args.round.toLowerCase()))
    .sort((a, b) => b.r.date.localeCompare(a.r.date) || (b.r.amount ?? 0) - (a.r.amount ?? 0));
  return {
    total: rows.length,
    results: rows.slice(0, limit).map(({ s, r }) => ({ startup: { slug: s.slug, name: s.name, one_liner: s.oneLiner, category: s.category.slug }, ...roundOut(r) })),
  };
}

// ---------- investors and people ----------

function dealsOut(deals: Deal[], limit: number) {
  const by = new Map<string, { startup: Startup; rounds: FundingRound[]; lead: boolean }>();
  for (const d of deals) {
    const e = by.get(d.startup.slug) ?? { startup: d.startup, rounds: [], lead: false };
    e.rounds.push(d.round);
    e.lead ||= d.lead;
    by.set(d.startup.slug, e);
  }
  const all = [...by.values()];
  return {
    total: all.length,
    items: all.slice(0, limit).map((e) => ({
      slug: e.startup.slug,
      name: e.startup.name,
      category: e.startup.category.slug,
      status: e.startup.status,
      led: e.lead,
      rounds: e.rounds.map((r) => ({ round: r.round, date: r.date, amount_usd_m: r.amount, source_url: r.source.url })),
    })),
  };
}

export async function getInvestorProfile(args: { slug: string; portfolio_limit?: number }) {
  const p = await getInvestor(args.slug.trim().toLowerCase());
  if (!p) return null;
  const doc = (await getStore()).investors.find((d) => d.id === p.investor.slug)!;
  const urlOf = (key: string | undefined) => (key ? (doc.sources[key]?.url ?? "") : "");
  const limit = Math.min(args.portfolio_limit ?? 50, 200);
  const portfolio = dealsOut(p.deals, limit);
  return {
    slug: p.investor.slug,
    name: p.investor.name,
    url: page(p.investor.href),
    type: p.type,
    hq: p.hq,
    founded: p.founded,
    aum_usd_m: p.aum,
    reputation_tier: p.tier,
    tier_reason: doc.tier_reason,
    source_url: urlOf(doc.source),
    links: p.links,
    thesis: p.thesis && doc.thesis ? { stages: p.thesis.stages, check_min_usd_m: p.thesis.checkMin, check_max_usd_m: p.thesis.checkMax, categories: p.thesis.categories.map((c) => c.slug), source_url: urlOf(doc.thesis.source) } : null,
    funds: doc.funds.map((f) => ({ name: f.name, vintage: f.vintage, size_usd_m: f.size_usd_m, source_url: urlOf(f.source) })),
    program: doc.program ? { terms: doc.program.terms, application_url: doc.program.application_url, next_deadline: doc.program.next_deadline, source_url: urlOf(doc.program.source) } : null,
    team: p.team.map((t) => ({ slug: t.person.slug, name: t.person.name, role: t.role })),
    portfolio_total: portfolio.total,
    portfolio: portfolio.items,
    alumni_total: p.alumni.length,
    alumni: p.alumni.slice(0, limit).map((a) => ({ slug: a.startup.slug, name: a.startup.name, batch: a.batch, year: a.year })),
    category_mix: p.categoryMix.map((c) => ({ category: c.category.slug, count: c.count })),
    top_coinvestors: p.coinvestors.slice(0, 10).map((c) => ({ ...ref(c.investor), deals: c.count })),
    exits: p.exits.map((s) => s.slug),
    sources: p.sources.map(src),
  };
}

export async function getPersonProfile(args: { slug: string }) {
  const p = await getPerson(args.slug.trim().toLowerCase());
  if (!p) return null;
  const deals = dealsOut(p.deals, 50);
  return {
    slug: p.slug,
    name: p.name,
    url: page(`/people/${p.slug}`),
    headline: p.headline,
    location: p.location,
    links: p.links,
    companies: p.companies.map((c) => ({ slug: c.startup.slug, name: c.startup.name, role: c.role, founder: c.founder, from: c.from, to: c.to })),
    experience: p.experience.map((e) => ({ org: e.org, role: e.role, from: e.from, to: e.to, outcome: e.outcome, source_url: e.source.url })),
    education: p.education.map((e) => ({ school: e.school, degree: e.degree, year: e.year, source_url: e.source.url })),
    affiliations: p.affiliations.map((a) => ({ investor: ref(a.investor), role: a.role, from: a.from, to: a.to, source_url: a.source.url })),
    angel_deals_total: deals.total,
    angel_deals: deals.items,
    sources: p.sources.map(src),
  };
}

// ---------- the server ----------

const json = (v: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(compact(v)) }] });
const notFound = (what: string, slug: string) => ({ content: [{ type: "text" as const, text: `No ${what} with slug "${slug}". Use the search tool to find the slug.` }], isError: true });
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const slugArg = z.string().min(1).max(120).describe("Slug from search results, e.g. \"anthropic\"");

/** A fresh server per request: the transport is stateless and the data is shared through src/data's cache. */
export function createServer() {
  const server = new McpServer(
    { name: MCP_NAME, title: `${SITE_NAME} startup tracker`, version: "1.0.0" },
    {
      instructions: `Read-only open data on venture-backed startups: profiles, funding rounds and investors, founders and angels, across ${SITE_NAME}'s categories. Money is US$ millions. Every fact carries its source URL; cite it. Missing fields are unknown, not zero. Start with search or list_categories, then get_startup / get_investor / get_person by slug.`,
    },
  );

  server.registerTool(
    "search",
    {
      title: "Search",
      description: "Find startups, investors (firms, accelerators) and people (founders, angels, partners) by name or keyword. Returns slugs to pass to get_startup, get_investor or get_person. Name matches rank first.",
      inputSchema: {
        query: z.string().min(1).max(200).describe("Name or keywords, e.g. \"vector database\" or \"Sequoia\""),
        type: z.enum(["any", "startup", "investor", "person"]).default("any").describe("Restrict to one kind"),
        limit: z.number().int().min(1).max(25).default(10),
      },
      annotations: { title: "Search", ...READ_ONLY },
    },
    async (a) => json(await search(a)),
  );

  server.registerTool(
    "get_startup",
    {
      title: "Get startup",
      description: "Full dossier for one startup: one-liner, description, category, tags, founded, HQ, stage, status, total raised, valuation, links, people (founders first), every funding round with lead and other investors, accelerator programs, exit, headcount, and all sources. Profile facts cite source_url, or field_sources for fields with their own source; each round cites its own source_url.",
      inputSchema: { slug: slugArg },
      annotations: { title: "Get startup", ...READ_ONLY },
    },
    async ({ slug }) => {
      const d = await getStartupDossier({ slug });
      return d ? json(d) : notFound("startup", slug);
    },
  );

  server.registerTool(
    "list_category",
    {
      title: "List category",
      description: "Startups in one category, filtered and sorted, paged. Default: active companies, ranked (tracked first by total raised, then discovered by name). tier tracked = fully sourced profile meeting inclusion rules; discovered = found and sourced, not yet enriched. Category slugs come from list_categories.",
      inputSchema: {
        category: z.string().min(1).max(80).describe("Category slug, e.g. \"ai-infrastructure\""),
        stage: z.enum(STARTUP_STAGES).optional().describe("Current stage"),
        region: z.enum(REGIONS).optional().describe("Derived from HQ"),
        tier: z.enum(["tracked", "discovered"]).optional(),
        status: z.enum(["active", "exited", "all"]).default("active").describe("exited = acquired, public or shut down"),
        tag: z.string().max(60).optional().describe("Exact tag, e.g. \"inference\""),
        sort: z.enum(SORTS).default("rank").describe("rank · raised (stated total raised, unknown last) · latest_round · valuation · name · founded (newest first)"),
        limit: z.number().int().min(1).max(50).default(20),
        offset: z.number().int().min(0).default(0),
      },
      annotations: { title: "List category", ...READ_ONLY },
    },
    async (a) => {
      const r = await listCategory(a);
      return "error" in r ? { content: [{ type: "text" as const, text: r.error! }], isError: true } : json(r);
    },
  );

  server.registerTool(
    "list_categories",
    {
      title: "List categories",
      description: "All categories with slug, name, short label and counts of active and tracked startups.",
      inputSchema: {},
      annotations: { title: "List categories", ...READ_ONLY },
    },
    async () => json(await listCategories()),
  );

  server.registerTool(
    "recent_rounds",
    {
      title: "Recent rounds",
      description: "Funding rounds, newest first, with startup, amount, valuation, lead and other investors, and source URL. Filter by date range, category, minimum amount or round type.",
      inputSchema: {
        from: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).optional().describe("Earliest date, YYYY, YYYY-MM or YYYY-MM-DD"),
        to: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).optional().describe("Latest date, inclusive"),
        category: z.string().max(80).optional().describe("Category slug"),
        min_amount_usd_m: z.number().min(0).optional().describe("Minimum round size, US$ millions"),
        round: z.string().max(40).optional().describe("Round type, e.g. \"Seed\", \"Series A\", \"Growth\""),
        limit: z.number().int().min(1).max(100).default(25),
      },
      annotations: { title: "Recent rounds", ...READ_ONLY },
    },
    async (a) => json(await recentRounds(a)),
  );

  server.registerTool(
    "get_investor",
    {
      title: "Get investor",
      description: "Profile of an investing firm, fund or accelerator: type, HQ, AUM, reputation tier, thesis, funds, program terms, team, and its portfolio computed from tracked rounds (rounds it joined, which it led, each with source URL), accelerator alumni, category mix, top co-investors and exits.",
      inputSchema: { slug: slugArg, portfolio_limit: z.number().int().min(1).max(200).default(50).describe("Max portfolio companies and alumni returned") },
      annotations: { title: "Get investor", ...READ_ONLY },
    },
    async ({ slug, portfolio_limit }) => {
      const d = await getInvestorProfile({ slug, portfolio_limit });
      return d ? json(d) : notFound("investor", slug);
    },
  );

  server.registerTool(
    "get_person",
    {
      title: "Get person",
      description: "Public professional profile of a founder, angel or investor partner: headline, location, companies (roles at tracked startups), prior experience, education, investor affiliations and personal angel deals, each with source URL.",
      inputSchema: { slug: slugArg },
      annotations: { title: "Get person", ...READ_ONLY },
    },
    async ({ slug }) => {
      const d = await getPersonProfile({ slug });
      return d ? json(d) : notFound("person", slug);
    },
  );

  return server;
}
