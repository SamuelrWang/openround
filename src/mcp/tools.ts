/**
 * The MCP server's tools: read-only queries over the same data snapshot the pages use (src/data). No
 * database: data/ YAML is the source of truth (production reads its .data/store.json snapshot). data/archive
 * is never loaded. Collector news is exposed only while SHOW_NEWS is on (src/data drops it otherwise).
 *
 * Shape, for agents: browse (list_categories) → filter (list_startups, list_rounds, list_investors, search)
 * → fetch (get_startup, get_investor, get_person). Lists return compact rows with stable ids, opaque cursors
 * and hard page caps; fetches take a `sections` selector. Every fact carries the URL of its source. Empty
 * fields are dropped (missing = unknown), money is US$ millions, and no response exceeds MAX_CHARS.
 */
import { createHash } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { MCP_NAME, SITE_NAME, SITE_URL } from "@/config";
import { byRank, getCategories, getInvestorProfiles, getPeople, getStartups, getStore, INVESTOR_LABEL, redirectFor, type Deal, type FundingRound, type Investor, type InvestorProfile, type Source, type Startup } from "@/data";
import { REGIONS, regionOf } from "@/data/regions";
import { ROLE_CATEGORIES } from "@/data/role-category";
import { INVESTOR_TYPES, ROUND_TYPES, STARTUP_STAGES } from "@/data/schema";
import { CONTRIBUTE_GUIDE } from "./contribute-guide";

/** Hard cap on one tool answer, in JSON characters (~15k tokens). Longest lists are halved until it fits. */
export const MAX_CHARS = 60_000;
/** Page sizes: default and hard maximum for every list tool. */
export const PAGE = { default: 20, max: 50 } as const;

const page = (path: string) => `${SITE_URL}${path}`;

// ---------- output helpers ----------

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

/** Enforce MAX_CHARS: halve the longest array until the JSON fits; report what was cut under `truncated`. */
export function fit(value: unknown, max = MAX_CHARS): string {
  const v = compact(value) as Record<string, unknown>;
  let text = JSON.stringify(v);
  const cut: Record<string, number> = {};
  while (text.length > max) {
    let best: { arr: unknown[]; path: string; size: number } | null = null;
    const walk = (x: unknown, path: string) => {
      if (Array.isArray(x)) {
        const size = JSON.stringify(x).length;
        if (x.length > 1 && (!best || size > best.size)) best = { arr: x, path, size };
        x.forEach((y, i) => walk(y, `${path}[${i}]`));
      } else if (x && typeof x === "object") for (const [k, y] of Object.entries(x)) walk(y, path ? `${path}.${k}` : k);
    };
    walk(v, "");
    if (!best) break;
    const b = best as { arr: unknown[]; path: string };
    cut[b.path] ??= b.arr.length;
    b.arr.splice(Math.ceil(b.arr.length / 2));
    v.truncated = { note: "Response cap reached; these lists were shortened (original length shown). Narrow the request: fewer sections, a smaller limit, or the paginated list tools.", lists: cut };
    text = JSON.stringify(v);
  }
  return text;
}

class ToolError extends Error {}

const ok = (v: unknown) => ({ content: [{ type: "text" as const, text: fit(v) }] });
const fail = (message: string) => ({ content: [{ type: "text" as const, text: message }], isError: true });
async function run(fn: () => Promise<unknown>) {
  try {
    return ok(await fn());
  } catch (e) {
    if (e instanceof ToolError) return fail(e.message);
    throw e;
  }
}

// ---------- cursors ----------

/** Cursors are opaque: the offset plus a hash of the filters, so a cursor only continues the query that made it. */
function queryKey(args: Record<string, unknown>) {
  const rest = Object.fromEntries(Object.entries(args).filter(([k, v]) => k !== "cursor" && k !== "limit" && k !== "fields" && v !== undefined).sort(([a], [b]) => a.localeCompare(b)));
  return createHash("sha1").update(JSON.stringify(rest)).digest("base64url").slice(0, 10);
}
function paginate<T>(all: T[], args: Record<string, unknown> & { limit?: number; cursor?: string }, page: { default: number; max: number } = PAGE) {
  const limit = Math.min(Math.max(args.limit ?? page.default, 1), page.max);
  const key = queryKey(args);
  let offset = 0;
  if (args.cursor) {
    let c: { o?: unknown; k?: unknown };
    try {
      c = JSON.parse(Buffer.from(args.cursor, "base64url").toString("utf8"));
    } catch {
      throw new ToolError("Invalid cursor. Pass next_cursor exactly as returned, with the same filters.");
    }
    if (c.k !== key || typeof c.o !== "number") throw new ToolError("This cursor belongs to a different query. Repeat the same filters and sort, or drop the cursor to start over.");
    offset = c.o;
  }
  const items = all.slice(offset, offset + limit);
  /** Cursor for the row after the first `n` of this page, or null at the end. */
  const cursorAfter = (n: number) => (offset + n < all.length ? Buffer.from(JSON.stringify({ o: offset + n, k: key })).toString("base64url") : null);
  return { total: all.length, items, next_cursor: cursorAfter(items.length), cursorAfter };
}

/**
 * Keep a list page under MAX_CHARS by ending it early: drop rows from the end and point next_cursor at the
 * first dropped row, so paging still reaches every row (fit() would cut rows without moving the cursor).
 */
export function pageFit<T extends { results: unknown[]; next_cursor: string | null }>(out: T, cursorAfter: (n: number) => string | null, max = MAX_CHARS - 2_000): T {
  let size = JSON.stringify(compact(out)).length;
  while (size > max && out.results.length > 1) {
    const keep = Math.max(1, Math.floor(out.results.length * Math.min(0.95, max / size)));
    out.results = out.results.slice(0, keep);
    out.next_cursor = cursorAfter(keep);
    size = JSON.stringify(compact(out)).length;
  }
  return out;
}

// ---------- keyword matching ----------

/** Lowercase words of a text, accents folded. */
export const tokenize = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9+#]+/)
    .filter(Boolean);

/** Query terms: words, or "quoted phrases" as one multi-word term. */
export function parseQuery(q: string | undefined): string[][] {
  const out: string[][] = [];
  for (const m of (q ?? "").matchAll(/"([^"]+)"|(\S+)/g)) {
    const t = tokenize(m[1] ?? m[2]);
    if (t.length) out.push(t);
  }
  return out;
}

/**
 * Whole-word match: a word of 4+ letters also matches longer words it starts ("robot" → "robotics"); a short
 * word matches itself or its plural ("sdr" → "sdrs", never "massdriver"; "ai" never "air").
 */
const wordHit = (token: string, w: string, prefix: boolean) => token === w || token === `${w}s` || (prefix && w.length >= 4 && token.startsWith(w));
/** A single word may match longer forms; the words of a "quoted phrase" match exactly (or plural). */
function hasTerm(tokens: string[], term: string[]) {
  const prefix = term.length === 1;
  outer: for (let i = 0; i + term.length <= tokens.length; i++) {
    for (let j = 0; j < term.length; j++) if (!wordHit(tokens[i + j], term[j], prefix)) continue outer;
    return true;
  }
  return false;
}

type Field = { tokens: string[]; weight: number };
const field = (text: string | string[], weight: number): Field => ({ tokens: tokenize(Array.isArray(text) ? text.join(" ") : text), weight });

/** Relevance of a document to query terms: each matched term scores its best field's weight. 0 = no match. */
export function relevance(fields: Field[], terms: string[][], mode: "all" | "any" = "all") {
  let score = 0;
  for (const t of terms) {
    let w = 0;
    for (const f of fields) if (f.weight > w && hasTerm(f.tokens, t)) w = f.weight;
    if (w) score += w;
    else if (mode === "all") return 0;
  }
  return score;
}

const MATCH_DOC = "Whole words; \"quoted phrase\" = one exact term; a single 4+ letter word also matches longer forms (robot → robotics).";

// ---------- role seniority ----------

export const SENIORITIES = ["intern", "entry", "senior", "unspecified"] as const;
export type Seniority = (typeof SENIORITIES)[number];

/**
 * A hint read from the job title only, never from the posting: intern, entry (new grad, junior, associate,
 * "Engineer I"), senior (senior, staff, principal, lead, head, director, VP, chief), else unspecified. Most
 * titles say no level ("Software Engineer"), so unspecified roles may still take new grads.
 */
export function seniorityOf(title: string): Seniority {
  const t = title.toLowerCase();
  if (/\b(intern|interns|internship|internships|co-?op|apprentice|apprenticeship)\b/.test(t)) return "intern";
  if (/\b(senior|sr|staff|principal|lead|head|director|vp|svp|evp|vice president|chief|distinguished|partner)\b/.test(t)) return "senior";
  if (/\b(new grad|new graduate|graduate|grad|entry[- ]level|junior|jr|early[- ]career|university|campus|associate|apprentice)\b/.test(t) || /\b(engineer|developer|scientist|analyst|designer|technician)\s+(i|1)\b/.test(t)) return "entry";
  return "unspecified";
}

// ---------- shared lookups, built once per data load ----------

const src = (s: Source) => ({ url: s.url, title: s.title, publisher: s.publisher, published: s.published, retrieved: s.retrieved });
const ref = (i: Investor) => ({ id: i.slug, name: i.name, type: i.type });

type Docs = Awaited<ReturnType<typeof getStore>>;
type Index = {
  key: Docs;
  startupDoc: Map<string, Docs["startups"][number]>;
  investorDoc: Map<string, Docs["investors"][number]>;
  byInvestor: Map<string, Set<string>>;
  ledBy: Map<string, Set<string>>;
  /** Weighted text fields per startup, for keyword relevance. */
  text: Map<string, Field[]>;
  /** Every open role at an active startup, with its seniority hint. */
  roles: { s: Startup; r: Startup["roles"][number]; seniority: Seniority; titleTokens: string[] }[];
  investorStats: Map<string, { portfolio: number; deals: number; leads: number; stages: Set<string>; last: string; categories: Set<string> }>;
};
let index: Index | null = null;

async function idx(): Promise<Index> {
  const store = await getStore();
  if (index?.key === store) return index;
  const [startups, profiles] = await Promise.all([getStartups(), getInvestorProfiles()]);
  const byInvestor = new Map<string, Set<string>>();
  const ledBy = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, v: string) => m.set(k, (m.get(k) ?? new Set()).add(v));
  for (const s of startups) {
    for (const r of s.rounds)
      for (const p of r.participants) {
        add(byInvestor, p.investor.slug, s.slug);
        if (p.lead) add(ledBy, p.investor.slug, s.slug);
      }
    for (const p of s.programs) add(byInvestor, p.investor.slug, s.slug);
  }
  const investorStats = new Map(
    profiles.map((p) => {
      const slug = p.investor.slug;
      return [
        slug,
        {
          portfolio: byInvestor.get(slug)?.size ?? 0,
          deals: new Set(p.deals.map((d) => d.startup.slug)).size,
          leads: ledBy.get(slug)?.size ?? 0,
          stages: new Set([...p.deals.map((d) => d.round.round), ...(p.thesis?.stages ?? [])]),
          last: p.deals[0]?.round.date ?? "",
          categories: new Set([...p.categoryMix.map((c) => c.category.slug), ...(p.thesis?.categories.map((c) => c.slug) ?? [])]),
        },
      ];
    }),
  );
  index = {
    key: store,
    startupDoc: new Map(store.startups.map((d) => [d.id, d])),
    investorDoc: new Map(store.investors.map((d) => [d.id, d])),
    byInvestor,
    ledBy,
    text: new Map(startups.map((s) => [s.slug, [field(s.name, 4), field(s.oneLiner, 3), field(s.tags.join(" "), 3), field(s.category.name, 1), field(s.description, 1)]])),
    roles: startups.filter((s) => s.status === "active").flatMap((s) => s.roles.map((r) => ({ s, r, seniority: seniorityOf(r.title), titleTokens: tokenize(r.title) }))),
    investorStats,
  };
  return index;
}

/** Source URL of a startup fact: its own field source when the file has one, else the profile source. */
function factSource(ix: Index, slug: string, field?: string) {
  const d = ix.startupDoc.get(slug);
  if (!d) return "";
  const key = (field && d.field_sources?.[field]) || d.source;
  return d.sources[key]?.url ?? "";
}

async function resolveStartup(id: string) {
  const startups = await getStartups();
  const slug = id.trim().toLowerCase();
  const s = startups.find((x) => x.slug === slug);
  if (s) return s;
  const to = await redirectFor(slug);
  return to ? startups.find((x) => x.slug === to) : undefined;
}

// ---------- categories ----------

export async function listCategories(args: { tags?: number }) {
  const [categories, startups] = await Promise.all([getCategories(), getStartups()]);
  const n = Math.min(args.tags ?? 10, 30);
  return {
    categories: categories.map((c) => {
      const inCat = startups.filter((s) => s.category.slug === c.slug);
      const active = inCat.filter((s) => s.status === "active");
      const tags = new Map<string, number>();
      for (const s of active) for (const t of s.tags) tags.set(t, (tags.get(t) ?? 0) + 1);
      return {
        id: c.slug,
        name: c.name,
        label: c.label,
        active: active.length,
        tracked: active.filter((s) => s.tier === "tracked").length,
        exited: inCat.length - active.length,
        top_tags: [...tags].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([tag, count]) => ({ tag, count })),
      };
    }),
  };
}

// ---------- startups ----------

const STARTUP_FIELDS = ["category", "tags", "hq", "region", "founded", "valuation", "latest_round", "tier", "status", "website", "open_roles", "lead_investors", "url", "sources"] as const;
type StartupField = (typeof STARTUP_FIELDS)[number];

function startupRow(ix: Index, s: Startup, fields: readonly StartupField[]) {
  const f = new Set(fields);
  const r = s.rounds[0];
  const row: Record<string, unknown> = { id: s.slug, name: s.name, one_liner: s.oneLiner, stage: s.stage, raised_usd_m: s.raised };
  if (f.has("category")) row.category = s.category.slug;
  if (f.has("tags")) row.tags = s.tags;
  if (f.has("hq")) row.hq = s.hq;
  if (f.has("region")) row.region = s.hq ? regionOf(s.hq) : "";
  if (f.has("founded")) row.founded = s.founded;
  if (f.has("valuation")) row.valuation_usd_m = s.valuation;
  if (f.has("latest_round") && r) row.latest_round = { round: r.round, date: r.date, amount_usd_m: r.amount, source_url: r.source.url };
  if (f.has("tier")) row.tier = s.tier;
  if (f.has("status")) row.status = s.status;
  if (f.has("website")) row.website = s.links.website;
  if (f.has("open_roles")) row.open_roles = s.roles.length;
  if (f.has("lead_investors")) row.lead_investors = [...new Set(s.rounds.flatMap((x) => x.participants.filter((p) => p.lead).map((p) => p.investor.slug)))].slice(0, 5);
  if (f.has("url")) row.url = page(`/s/${s.slug}`);
  if (f.has("sources")) row.sources = { profile: factSource(ix, s.slug), raised: s.raised !== null && !s.raisedSummed ? factSource(ix, s.slug, "total_raised_usd_m") : "", valuation: s.valuation !== null ? factSource(ix, s.slug, "valuation_usd_m") : "", founded: s.founded ? factSource(ix, s.slug, "founded") : "" };
  // No published total: raised is the sum of the known rounds, each cited on its own (list_rounds / get_startup rounds).
  if (s.raised !== null && s.raisedSummed) row.raised_basis = "sum_of_rounds";
  return row;
}

const STARTUP_SORTS = ["relevance", "rank", "raised", "latest_round", "valuation", "founded", "name"] as const;

export interface StartupFilter {
  category?: string;
  tag?: string;
  stage?: (typeof STARTUP_STAGES)[number][];
  region?: (typeof REGIONS)[number];
  hq?: string;
  founded_min?: number;
  founded_max?: number;
  raised_min?: number;
  raised_max?: number;
  valuation_min?: number;
  valuation_max?: number;
  last_round_from?: string;
  last_round_to?: string;
  investor?: string;
  investor_led?: boolean;
  tier?: "tracked" | "discovered";
  status?: "active" | "exited" | "all";
  has_open_roles?: boolean;
  role_function?: (typeof ROLE_CATEGORIES)[number];
  query?: string;
  match?: "all" | "any";
  sort?: (typeof STARTUP_SORTS)[number];
  fields?: StartupField[];
  limit?: number;
  cursor?: string;
}

export async function listStartups(args: StartupFilter) {
  const [ix, categories] = await Promise.all([idx(), getCategories()]);
  if (args.category && !categories.some((c) => c.slug === args.category)) throw new ToolError(`Unknown category "${args.category}". Valid ids: ${categories.map((c) => c.slug).join(", ")}`);
  const status = args.status ?? "active";
  const tag = args.tag?.toLowerCase().trim();
  const hq = args.hq?.toLowerCase().trim();
  const terms = parseQuery(args.query);
  const score = new Map<string, number>();
  const matches = (s: Startup) => {
    if (!terms.length) return true;
    const r = relevance(ix.text.get(s.slug)!, terms, args.match ?? "all");
    if (r) score.set(s.slug, r);
    return r > 0;
  };
  const inv = args.investor?.trim().toLowerCase();
  const backed = inv ? ((args.investor_led ? ix.ledBy.get(inv) : ix.byInvestor.get(inv)) ?? new Set<string>()) : null;
  if (inv && !ix.investorDoc.has(inv) && !ix.byInvestor.has(inv)) throw new ToolError(`No investor with id "${inv}". Find it with search (type investor) or list_investors.`);
  const year = (s: Startup) => (s.founded ? Number(s.founded) : NaN);
  const lastTo = args.last_round_to ? args.last_round_to + "￿" : "";
  const latest = (s: Startup) => s.rounds[0]?.date ?? "";
  const list = (await getStartups()).filter(
    (s) =>
      (status === "all" || (status === "active" ? s.status === "active" : s.status !== "active")) &&
      (!args.category || s.category.slug === args.category) &&
      (!tag || s.tags.includes(tag)) &&
      (!args.stage?.length || args.stage.includes(s.stage)) &&
      (!args.region || regionOf(s.hq) === args.region) &&
      (!hq || s.hq.toLowerCase().includes(hq)) &&
      (args.founded_min === undefined || year(s) >= args.founded_min) &&
      (args.founded_max === undefined || year(s) <= args.founded_max) &&
      (args.raised_min === undefined || (s.raised ?? -1) >= args.raised_min) &&
      (args.raised_max === undefined || (s.raised !== null && s.raised <= args.raised_max)) &&
      (args.valuation_min === undefined || (s.valuation ?? -1) >= args.valuation_min) &&
      (args.valuation_max === undefined || (s.valuation !== null && s.valuation <= args.valuation_max)) &&
      (!args.last_round_from || (latest(s) !== "" && latest(s) >= args.last_round_from)) &&
      (!lastTo || (latest(s) !== "" && latest(s) <= lastTo)) &&
      (!backed || backed.has(s.slug)) &&
      (!args.tier || s.tier === args.tier) &&
      (args.has_open_roles === undefined || s.roles.length > 0 === args.has_open_roles) &&
      (!args.role_function || s.roles.some((r) => r.category === args.role_function)) &&
      matches(s),
  );
  const sort = args.sort ?? (terms.length ? "relevance" : "rank");
  list.sort(
    sort === "relevance" ? (a, b) => (score.get(b.slug) ?? 0) - (score.get(a.slug) ?? 0) || byRank(a, b)
    : sort === "raised" ? (a, b) => (b.raised ?? -1) - (a.raised ?? -1) || byRank(a, b)
    : sort === "latest_round" ? (a, b) => latest(b).localeCompare(latest(a)) || byRank(a, b)
    : sort === "valuation" ? (a, b) => (b.valuation ?? -1) - (a.valuation ?? -1) || byRank(a, b)
    : sort === "founded" ? (a, b) => (b.founded || "0").localeCompare(a.founded || "0") || byRank(a, b)
    : sort === "name" ? (a, b) => a.name.localeCompare(b.name)
    : byRank,
  );
  const p = paginate(list, { ...args, sort });
  return pageFit({ total: p.total, sort, results: p.items.map((s) => startupRow(ix, s, args.fields ?? [])), next_cursor: p.next_cursor }, p.cursorAfter);
}

const STARTUP_SECTIONS = ["profile", "people", "rounds", "programs", "roles", "news", "media", "headcount", "sources"] as const;
/** News items get_startup returns; the rest page through list_news {startup}. */
const DOSSIER_NEWS = 25;
const STARTUP_DEFAULT = ["profile", "people", "rounds", "programs"] as const;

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

export async function getStartupDossier(args: { id: string; sections?: (typeof STARTUP_SECTIONS)[number][] }) {
  const s = await resolveStartup(args.id);
  if (!s) throw new ToolError(`No startup with id "${args.id}". Find the id with search or list_startups.`);
  const ix = await idx();
  const doc = ix.startupDoc.get(s.slug)!;
  const urlOf = (key: string) => doc.sources[key]?.url ?? "";
  const want = new Set<string>(args.sections?.length ? args.sections : STARTUP_DEFAULT);
  const out: Record<string, unknown> = { id: s.slug, name: s.name, url: page(`/s/${s.slug}`), sections: [...want] };
  if (s.slug !== args.id.trim().toLowerCase()) out.renamed_from = args.id;
  if (want.has("profile")) {
    const head = s.headcount.at(-1);
    out.profile = {
      tier: s.tier,
      status: s.status,
      one_liner: s.oneLiner,
      description: s.description.join("\n\n"),
      category: { id: s.category.slug, name: s.category.name },
      tags: s.tags,
      founded: s.founded,
      founded_basis: doc.founded_basis,
      hq: s.hq,
      region: s.hq ? regionOf(s.hq) : "",
      stage: s.stage,
      raised_usd_m: s.raised,
      raised_basis: s.raised !== null && s.raisedSummed ? "sum_of_rounds" : undefined,
      valuation_usd_m: s.valuation,
      links: s.links,
      exit: s.exit ? { date: s.exit.date, note: s.exit.note, source_url: s.exit.source.url } : null,
      headcount: head ? { date: head.date, count: head.count, source_url: head.source.url } : null,
      open_roles: s.roles.length,
      found_via: s.foundVia,
      last_verified: s.lastVerified,
      /** Profile facts cite `source_url` unless the field has its own entry in `field_sources`. */
      source_url: urlOf(doc.source),
      field_sources: Object.fromEntries(Object.entries(doc.field_sources ?? {}).map(([field, key]) => [field, urlOf(key)])),
    };
  }
  if (want.has("people")) {
    const roleSource = new Map(doc.people.map((p) => [p.person, urlOf(p.source)]));
    out.people = s.people.map((p) => ({ id: p.slug, name: p.name, role: p.role, founder: p.founder, source_url: roleSource.get(p.slug) }));
  }
  if (want.has("rounds")) out.rounds = s.rounds.map(roundOut);
  if (want.has("programs")) {
    const programSource = new Map(doc.programs.map((p) => [p.program, urlOf(p.source)]));
    out.programs = s.programs.map((p) => ({ id: p.investor.slug, name: p.investor.name, batch: p.batch, year: p.year, source_url: programSource.get(p.investor.slug) }));
  }
  if (want.has("roles")) {
    out.roles_total = s.roles.length;
    out.roles_by_function = s.roles.reduce<Record<string, number>>((a, r) => ((a[r.category] = (a[r.category] ?? 0) + 1), a), {});
    // Each role's URL is its posting on the company's job board: its own source.
    out.roles = s.roles.slice(0, 100).map((r) => ({ title: r.title, function: r.category, seniority: seniorityOf(r.title), team: r.team, location: r.location, remote: r.remote || undefined, first_seen: r.firstSeen, url: r.url }));
    if (s.roles.length > 100) out.roles_more = `Showing 100 of ${s.roles.length}. Page through all with list_roles {startup: "${s.slug}"}.`;
  }
  // News (feed items) and media (press, podcasts, talks): each item's url is its own source.
  if (want.has("news")) {
    out.news_total = s.news.length;
    out.news = s.news.slice(0, DOSSIER_NEWS).map((n) => ({ date: n.date, headline: n.headline, outlet: n.outlet, url: n.url }));
    if (s.news.length > DOSSIER_NEWS) out.news_more = `Showing the newest ${DOSSIER_NEWS} of ${s.news.length}. Page through all with list_news {startup: "${s.slug}"}.`;
  }
  if (want.has("media")) out.media = s.media.map((n) => ({ date: n.date, headline: n.headline, outlet: n.outlet, type: n.type, url: n.url }));
  if (want.has("headcount")) out.headcount = s.headcount.map((h) => ({ date: h.date, count: h.count, source_url: h.source.url }));
  if (want.has("sources")) out.sources = s.sources.map(src);
  return out;
}

// ---------- rounds ----------

const ROUND_FIELDS = ["valuation", "leads", "investors", "category", "confidence"] as const;

export async function listRounds(args: {
  from?: string;
  to?: string;
  category?: string;
  tag?: string;
  region?: (typeof REGIONS)[number];
  hq?: string;
  query?: string;
  match?: "all" | "any";
  round?: (typeof ROUND_TYPES)[number][];
  investor?: string;
  investor_led?: boolean;
  startup?: string;
  amount_min?: number;
  amount_max?: number;
  sort?: "date" | "amount";
  fields?: (typeof ROUND_FIELDS)[number][];
  limit?: number;
  cursor?: string;
}) {
  // Dates are YYYY, YYYY-MM or YYYY-MM-DD; string comparison, with `to` inclusive of its whole period.
  const to = args.to ? args.to + "￿" : "";
  const inv = args.investor?.trim().toLowerCase();
  const f = new Set(args.fields ?? []);
  const [categories, ix] = await Promise.all([getCategories(), idx()]);
  if (args.category && !categories.some((c) => c.slug === args.category)) throw new ToolError(`Unknown category "${args.category}". Valid ids: ${categories.map((c) => c.slug).join(", ")}`);
  const one = args.startup ? await resolveStartup(args.startup) : undefined;
  if (args.startup && !one) throw new ToolError(`No startup with id "${args.startup}". Find the id with search or list_startups.`);
  const tag = args.tag?.toLowerCase().trim();
  const hq = args.hq?.toLowerCase().trim();
  const terms = parseQuery(args.query);
  const rows = (await getStartups())
    .filter(
      (s) =>
        (!args.category || s.category.slug === args.category) &&
        (!one || s.slug === one.slug) &&
        (!tag || s.tags.includes(tag)) &&
        (!args.region || regionOf(s.hq) === args.region) &&
        (!hq || s.hq.toLowerCase().includes(hq)) &&
        (!terms.length || relevance(ix.text.get(s.slug)!, terms, args.match ?? "all") > 0),
    )
    .flatMap((s) => s.rounds.map((r) => ({ s, r })))
    .filter(
      ({ r }) =>
        (!args.from || r.date >= args.from) &&
        (!to || r.date <= to) &&
        (!args.round?.length || (args.round as string[]).includes(r.round)) &&
        (args.amount_min === undefined || (r.amount ?? -1) >= args.amount_min) &&
        (args.amount_max === undefined || (r.amount !== null && r.amount <= args.amount_max)) &&
        (!inv || r.participants.some((p) => p.investor.slug === inv && (!args.investor_led || p.lead))),
    );
  rows.sort(args.sort === "amount" ? (a, b) => (b.r.amount ?? -1) - (a.r.amount ?? -1) || b.r.date.localeCompare(a.r.date) : (a, b) => b.r.date.localeCompare(a.r.date) || (b.r.amount ?? 0) - (a.r.amount ?? 0));
  const p = paginate(rows, args);
  return pageFit({
    total: p.total,
    results: p.items.map(({ s, r }) => {
      const row: Record<string, unknown> = { startup_id: s.slug, startup: s.name, round: r.round, date: r.date, amount_usd_m: r.amount };
      if (f.has("valuation")) Object.assign(row, { valuation_usd_m: r.valuation, valuation_basis: r.basis });
      if (f.has("leads")) row.leads = r.participants.filter((x) => x.lead).map((x) => x.investor.slug);
      if (f.has("investors")) row.investors = r.participants.filter((x) => !x.lead).map((x) => x.investor.slug);
      if (f.has("category")) row.category = s.category.slug;
      if (f.has("confidence")) row.confidence = r.confidence;
      row.source_url = r.source.url;
      return row;
    }),
    next_cursor: p.next_cursor,
  }, p.cursorAfter);
}

// ---------- roles ----------

/** Role rows are short, so pages run larger than the other lists. */
export const ROLE_PAGE = { default: 100, max: 200 } as const;
const ROLE_FIELDS = ["team", "category", "raised", "hq"] as const;

export async function listRoles(args: {
  function?: (typeof ROLE_CATEGORIES)[number][];
  seniority?: Seniority[];
  query?: string;
  match?: "all" | "any";
  location?: string;
  remote?: boolean;
  posted_from?: string;
  stage?: (typeof STARTUP_STAGES)[number][];
  category?: string;
  tag?: string;
  region?: (typeof REGIONS)[number];
  startup?: string;
  sort?: "rank" | "newest";
  fields?: (typeof ROLE_FIELDS)[number][];
  limit?: number;
  cursor?: string;
}) {
  const [ix, categories] = await Promise.all([idx(), getCategories()]);
  if (args.category && !categories.some((c) => c.slug === args.category)) throw new ToolError(`Unknown category "${args.category}". Valid ids: ${categories.map((c) => c.slug).join(", ")}`);
  const one = args.startup ? await resolveStartup(args.startup) : undefined;
  if (args.startup && !one) throw new ToolError(`No startup with id "${args.startup}". Find the id with search or list_startups.`);
  const tag = args.tag?.toLowerCase().trim();
  const loc = args.location?.toLowerCase().trim();
  const terms = parseQuery(args.query);
  const fn = args.function?.length ? new Set<string>(args.function) : null;
  const sen = args.seniority?.length ? new Set<string>(args.seniority) : null;
  const rows = ix.roles.filter(
    ({ s, r, seniority, titleTokens }) =>
      (!one || s.slug === one.slug) &&
      (!args.stage?.length || args.stage.includes(s.stage)) &&
      (!args.category || s.category.slug === args.category) &&
      (!tag || s.tags.includes(tag)) &&
      (!args.region || regionOf(s.hq) === args.region) &&
      (!fn || fn.has(r.category)) &&
      (!sen || sen.has(seniority)) &&
      (args.remote === undefined || r.remote === args.remote) &&
      (!loc || r.location.toLowerCase().includes(loc) || r.locations.some((l) => l.toLowerCase().includes(loc))) &&
      (!args.posted_from || r.firstSeen >= args.posted_from) &&
      (!terms.length || relevance([{ tokens: titleTokens, weight: 1 }], terms, args.match ?? "all") > 0),
  );
  const sort = args.sort ?? "rank";
  if (sort === "newest") rows.sort((a, b) => b.r.firstSeen.localeCompare(a.r.firstSeen) || byRank(a.s, b.s));
  else rows.sort((a, b) => byRank(a.s, b.s) || a.r.title.localeCompare(b.r.title));
  const p = paginate(rows, { ...args, sort }, ROLE_PAGE);
  const f = new Set(args.fields ?? []);
  const out: Record<string, unknown> = { total: p.total, companies: new Set(rows.map((x) => x.s.slug)).size, sort };
  // First page only: how the whole result splits, so an agent can narrow before paging.
  if (!args.cursor) {
    const count = (key: (x: (typeof rows)[number]) => string) => rows.reduce<Record<string, number>>((a, x) => ((a[key(x)] = (a[key(x)] ?? 0) + 1), a), {});
    out.by_seniority = count((x) => x.seniority);
    out.by_function = count((x) => x.r.category);
  }
  const results = p.items.map(({ s, r, seniority }) => {
    const row: Record<string, unknown> = { title: r.title, company_id: s.slug, company: s.name, stage: s.stage, function: r.category, seniority, location: r.location, remote: r.remote || undefined, first_seen: r.firstSeen, url: r.url };
    if (f.has("team")) row.team = r.team;
    if (f.has("category")) row.category = s.category.slug;
    if (f.has("raised")) row.raised_usd_m = s.raised;
    if (f.has("hq")) row.hq = s.hq;
    return row;
  });
  return pageFit({ ...out, results, next_cursor: p.next_cursor }, p.cursorAfter);
}

// ---------- news and media ----------

export const NEWS_PAGE = { default: 50, max: 200 } as const;

export async function listNews(args: {
  kind?: "news" | "media" | "all";
  query?: string;
  match?: "all" | "any";
  from?: string;
  to?: string;
  stage?: (typeof STARTUP_STAGES)[number][];
  category?: string;
  tag?: string;
  region?: (typeof REGIONS)[number];
  startup?: string;
  limit?: number;
  cursor?: string;
}) {
  const categories = await getCategories();
  if (args.category && !categories.some((c) => c.slug === args.category)) throw new ToolError(`Unknown category "${args.category}". Valid ids: ${categories.map((c) => c.slug).join(", ")}`);
  const one = args.startup ? await resolveStartup(args.startup) : undefined;
  if (args.startup && !one) throw new ToolError(`No startup with id "${args.startup}". Find the id with search or list_startups.`);
  const kind = args.kind ?? "all";
  const tag = args.tag?.toLowerCase().trim();
  const to = args.to ? args.to + "￿" : "";
  const terms = parseQuery(args.query);
  const rows = (await getStartups())
    .filter(
      (s) =>
        (!one || s.slug === one.slug) &&
        (!args.stage?.length || args.stage.includes(s.stage)) &&
        (!args.category || s.category.slug === args.category) &&
        (!tag || s.tags.includes(tag)) &&
        (!args.region || regionOf(s.hq) === args.region),
    )
    .flatMap((s) => [...(kind === "media" ? [] : s.news.map((a) => ({ s, a, kind: "news" }))), ...(kind === "news" ? [] : s.media.map((a) => ({ s, a, kind: "media" })))])
    .filter(({ a }) => (!args.from || a.date >= args.from) && (!to || a.date <= to) && (!terms.length || relevance([field(a.headline, 1)], terms, args.match ?? "all") > 0));
  rows.sort((x, y) => y.a.date.localeCompare(x.a.date) || byRank(x.s, y.s));
  const p = paginate(rows, { ...args, kind }, NEWS_PAGE);
  return pageFit({
    total: p.total,
    results: p.items.map(({ s, a, kind }) => ({ startup_id: s.slug, startup: s.name, date: a.date, headline: a.headline, outlet: a.outlet, kind, type: kind === "media" ? a.type : undefined, url: a.url })),
    next_cursor: p.next_cursor,
  }, p.cursorAfter);
}

// ---------- investors ----------

const INVESTOR_FIELDS = ["hq", "tier", "one_liner", "website", "categories", "stages", "last_deal", "aum", "url", "sources"] as const;
const INVESTOR_SORTS = ["portfolio", "leads", "recent", "tier", "name"] as const;

export async function listInvestors(args: {
  type?: (typeof INVESTOR_TYPES)[number][];
  category?: string;
  stage?: string;
  hq?: string;
  tier_max?: 1 | 2 | 3;
  min_portfolio?: number;
  query?: string;
  sort?: (typeof INVESTOR_SORTS)[number];
  fields?: (typeof INVESTOR_FIELDS)[number][];
  limit?: number;
  cursor?: string;
}) {
  const ix = await idx();
  const hq = args.hq?.toLowerCase().trim();
  const q = args.query?.toLowerCase().trim();
  const stage = args.stage?.toLowerCase();
  const stat = (p: InvestorProfile) => ix.investorStats.get(p.investor.slug)!;
  const list = (await getInvestorProfiles()).filter(
    (p) =>
      (!args.type?.length || args.type.includes(p.type)) &&
      (!args.category || stat(p).categories.has(args.category)) &&
      (!stage || [...stat(p).stages].some((x) => x.toLowerCase() === stage)) &&
      (!hq || p.hq.toLowerCase().includes(hq)) &&
      (!args.tier_max || (p.tier !== null && p.tier <= args.tier_max)) &&
      (args.min_portfolio === undefined || stat(p).portfolio >= args.min_portfolio) &&
      (!q || p.investor.name.toLowerCase().includes(q)),
  );
  const sort = args.sort ?? "portfolio";
  list.sort(
    sort === "leads" ? (a, b) => stat(b).leads - stat(a).leads || stat(b).portfolio - stat(a).portfolio
    : sort === "recent" ? (a, b) => stat(b).last.localeCompare(stat(a).last)
    : sort === "tier" ? (a, b) => (a.tier ?? 4) - (b.tier ?? 4) || stat(b).portfolio - stat(a).portfolio
    : sort === "name" ? (a, b) => a.investor.name.localeCompare(b.investor.name)
    : (a, b) => stat(b).portfolio - stat(a).portfolio || stat(b).leads - stat(a).leads,
  );
  const f = new Set(args.fields ?? []);
  const p = paginate(list, { ...args, sort });
  return pageFit({
    total: p.total,
    sort,
    results: p.items.map((x) => {
      const st = stat(x);
      const doc = ix.investorDoc.get(x.investor.slug);
      const row: Record<string, unknown> = { id: x.investor.slug, name: x.investor.name, type: x.type, portfolio: st.portfolio, leads: st.leads };
      if (f.has("hq")) row.hq = x.hq;
      if (f.has("tier")) row.tier = x.tier;
      if (f.has("one_liner")) row.one_liner = x.oneLiner;
      if (f.has("website")) row.website = x.links.website;
      if (f.has("categories")) row.categories = x.categoryMix.slice(0, 5).map((c) => ({ id: c.category.slug, count: c.count }));
      if (f.has("stages")) row.stages = [...st.stages];
      if (f.has("last_deal")) row.last_deal = st.last;
      if (f.has("aum")) row.aum_usd_m = x.aum;
      if (f.has("url")) row.url = page(x.investor.href);
      if (f.has("sources") && doc) row.source_url = doc.sources[doc.source]?.url;
      return row;
    }),
    next_cursor: p.next_cursor,
  }, p.cursorAfter);
}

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
      id: e.startup.slug,
      name: e.startup.name,
      category: e.startup.category.slug,
      status: e.startup.status,
      led: e.lead,
      rounds: e.rounds.map((r) => ({ round: r.round, date: r.date, amount_usd_m: r.amount, source_url: r.source.url })),
    })),
  };
}

const INVESTOR_SECTIONS = ["profile", "team", "portfolio", "alumni", "stats", "media", "sources"] as const;
const INVESTOR_DEFAULT = ["profile", "team", "stats", "portfolio"] as const;

export async function getInvestorProfile(args: { id: string; sections?: (typeof INVESTOR_SECTIONS)[number][]; limit?: number }) {
  const slug = args.id.trim().toLowerCase();
  const p = (await getInvestorProfiles()).find((x) => x.investor.slug === slug);
  if (!p) throw new ToolError(`No investor with id "${args.id}". Find the id with search (type investor) or list_investors. Angels are people: use get_person.`);
  const ix = await idx();
  const doc = ix.investorDoc.get(slug)!;
  const urlOf = (key: string | undefined) => (key ? (doc.sources[key]?.url ?? "") : "");
  const want = new Set<string>(args.sections?.length ? args.sections : INVESTOR_DEFAULT);
  const limit = Math.min(args.limit ?? 25, 100);
  const out: Record<string, unknown> = { id: slug, name: p.investor.name, url: page(p.investor.href), sections: [...want] };
  if (want.has("profile"))
    out.profile = {
      type: p.type,
      type_label: INVESTOR_LABEL[p.type],
      one_liner: p.oneLiner,
      description: p.description.join("\n\n"),
      hq: p.hq,
      offices: p.offices,
      founded: p.founded,
      aum_usd_m: p.aum,
      reputation_tier: p.tier,
      tier_reason: doc.tier_reason,
      links: p.links,
      thesis: p.thesis && doc.thesis ? { stages: p.thesis.stages, check_min_usd_m: p.thesis.checkMin, check_max_usd_m: p.thesis.checkMax, sweet_spot: p.thesis.sweetSpot, lead_style: p.thesis.leadStyle, sectors: p.thesis.sectors, geography: p.thesis.geography, categories: p.thesis.categories.map((c) => c.slug), source_url: urlOf(doc.thesis.source) } : null,
      funds: doc.funds.map((f) => ({ name: f.name, vintage: f.vintage, size_usd_m: f.size_usd_m, source_url: urlOf(f.source) })),
      program: doc.program ? { terms: doc.program.terms, application_url: doc.program.application_url, next_deadline: doc.program.next_deadline, source_url: urlOf(doc.program.source) } : null,
      programs: p.programs,
      /** Profile facts cite `source_url` unless they carry their own. */
      source_url: urlOf(doc.source),
    };
  if (want.has("team")) out.team = p.team.map((t) => ({ id: t.person.slug, name: t.person.name, role: t.role, focus: t.focus }));
  if (want.has("stats")) {
    const st = ix.investorStats.get(slug)!;
    out.stats = {
      portfolio: st.portfolio,
      deals: st.deals,
      leads: st.leads,
      alumni: p.alumni.length,
      last_deal: st.last,
      category_mix: p.categoryMix.map((c) => ({ category: c.category.slug, count: c.count })),
      stages: [...st.stages],
      top_coinvestors: p.coinvestors.slice(0, 10).map((c) => ({ ...ref(c.investor), deals: c.count })),
      exits: p.exits.map((s) => s.slug),
      computed_from: "tracked rounds and programs; each round's source is in portfolio or list_rounds",
    };
  }
  if (want.has("portfolio")) {
    const d = dealsOut(p.deals, limit);
    out.portfolio_total = d.total;
    out.portfolio = d.items;
    if (d.total > limit) out.portfolio_more = `Showing ${limit} of ${d.total}. Page through all with list_startups {investor: "${slug}"} or list_rounds {investor: "${slug}"}.`;
  }
  if (want.has("alumni")) {
    out.alumni_total = p.alumni.length;
    out.alumni = p.alumni.slice(0, limit).map((a) => ({ id: a.startup.slug, name: a.startup.name, batch: a.batch, year: a.year }));
  }
  if (want.has("media")) out.media = p.media.slice(0, 50).map((m) => ({ date: m.date, title: m.title, outlet: m.outlet, type: m.type, url: m.url }));
  if (want.has("sources")) out.sources = p.sources.map(src);
  return out;
}

// ---------- people ----------

const PERSON_SECTIONS = ["profile", "companies", "experience", "education", "affiliations", "deals", "cofounders", "coinvestors", "media", "sources"] as const;

export async function getPersonProfile(args: { id: string; sections?: (typeof PERSON_SECTIONS)[number][] }) {
  const slug = args.id.trim().toLowerCase();
  const p = (await getPeople()).find((x) => x.slug === slug);
  if (!p) throw new ToolError(`No person with id "${args.id}". Find the id with search (type person).`);
  const want = new Set<string>(args.sections?.length ? args.sections : PERSON_SECTIONS.filter((x) => x !== "sources"));
  const out: Record<string, unknown> = { id: slug, name: p.name, url: page(`/people/${slug}`), sections: [...want] };
  if (want.has("profile")) out.profile = { headline: p.headline, location: p.location, links: p.links };
  if (want.has("companies")) out.companies = p.companies.map((c) => ({ id: c.startup.slug, name: c.startup.name, role: c.role, founder: c.founder, from: c.from, to: c.to }));
  if (want.has("experience")) out.experience = p.experience.map((e) => ({ org: e.org, role: e.role, from: e.from, to: e.to, outcome: e.outcome, source_url: e.source.url }));
  if (want.has("education")) out.education = p.education.map((e) => ({ school: e.school, degree: e.degree, year: e.year, source_url: e.source.url }));
  if (want.has("affiliations")) out.affiliations = p.affiliations.map((a) => ({ investor: ref(a.investor), role: a.role, from: a.from, to: a.to, source_url: a.source.url }));
  if (want.has("deals")) {
    const d = dealsOut(p.deals, 50);
    out.angel_deals_total = d.total;
    out.angel_deals = d.items;
  }
  // Computed from tracked startups' people and rounds; each underlying fact is sourced there.
  if (want.has("cofounders")) out.cofounders = p.cofounders.map((c) => ({ id: c.person.slug, name: c.person.name, startup: c.startup.slug }));
  if (want.has("coinvestors")) out.coinvestors = p.coinvestors.slice(0, 20).map((c) => ({ ...ref(c.investor), deals: c.count }));
  if (want.has("media")) out.media = p.media.map((m) => ({ date: m.date, title: m.title, outlet: m.outlet, type: m.type, url: m.url }));
  if (want.has("sources")) out.sources = p.sources.map(src);
  return out;
}

// ---------- search ----------

type Hit = { type: "startup" | "investor" | "person"; id: string; name: string; sub: string; fields: Field[]; boost: number };
let hitCache: { key: unknown; hits: Hit[] } | null = null;

async function hits(): Promise<Hit[]> {
  const store = await getStore();
  if (hitCache?.key === store) return hitCache.hits;
  const [startups, people, profiles] = await Promise.all([getStartups(), getPeople(), getInvestorProfiles()]);
  const out: Hit[] = [];
  for (const s of startups) out.push({ type: "startup", id: s.slug, name: s.name, sub: s.oneLiner, fields: [field(s.name, 4), field(s.oneLiner, 3), field(s.tags, 3), field(s.category.name, 1)], boost: (s.tier === "tracked" ? 2 : 0) + (s.status === "active" ? 1 : 0) });
  for (const i of profiles) out.push({ type: "investor", id: i.investor.slug, name: i.investor.name, sub: i.oneLiner || INVESTOR_LABEL[i.type], fields: [field(i.investor.name, 4), field(i.oneLiner, 3), field([i.type, i.hq], 1)], boost: i.tier ? 4 - i.tier : 0 });
  for (const p of people) out.push({ type: "person", id: p.slug, name: p.name, sub: p.headline, fields: [field(p.name, 4), field(p.headline, 3), field(p.companies.map((c) => c.startup.name), 2)], boost: 0 });
  hitCache = { key: store, hits: out };
  return out;
}

function score(h: Hit, q: string, terms: string[][]) {
  const n = h.name.toLowerCase();
  let s = 0;
  if (n === q) s = 100;
  else if (n.startsWith(q)) s = 80;
  else if (n.split(/[\s.\-]+/).some((w) => w.startsWith(q))) s = 65;
  else if (q.length >= 4 && n.includes(q)) s = 55;
  else {
    // Keywords: whole-word matches across the text fields, stronger fields first.
    const r = relevance(h.fields, terms);
    if (r) s = 20 + Math.min(r, 30);
  }
  return s ? s + h.boost : 0;
}

export async function search(args: { query: string; type?: "any" | "startup" | "investor" | "person"; limit?: number; cursor?: string }) {
  const q = args.query.trim().toLowerCase().replace(/"/g, "");
  const terms = parseQuery(args.query);
  const type = args.type ?? "any";
  const ranked = (await hits())
    .filter((h) => type === "any" || h.type === type)
    .map((h) => ({ h, s: score(h, q, terms) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.h.name.localeCompare(b.h.name));
  const p = paginate(ranked, { ...args, type, limit: Math.min(args.limit ?? 10, 25) });
  return pageFit({ total: p.total, results: p.items.map(({ h }) => ({ type: h.type, id: h.id, name: h.name, sub: h.sub })), next_cursor: p.next_cursor }, p.cursorAfter);
}

// ---------- the server ----------

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const id = z.string().min(1).max(120).describe("Stable id (slug) from a list or search result, e.g. \"anthropic\"");
const limit = (def: number, max: number) => z.number().int().min(1).max(max).default(def).describe(`Rows per page (max ${max})`);
const cursor = z.string().max(400).optional().describe("next_cursor from the previous page; keep every other argument the same");
const date = z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/);
const CONVENTIONS = "Money is US$ millions. Missing fields are unknown, not zero. Every fact carries a source_url: cite it.";

export const FLOW = `How to use: 1) list_categories to see category ids, counts and common tags. 2) Filter with list_startups, list_rounds, list_investors, list_roles (open jobs across companies) or list_news (news and media links), or search by name. Lists return compact rows with stable ids; follow next_cursor to reach every row. 3) Fetch one entity with get_startup / get_investor / get_person, asking only for the sections you need. Keyword filters match whole words; use match "any" with synonyms (e.g. sdr bdr outbound) to widen. ${CONVENTIONS} Answers are capped at ${MAX_CHARS.toLocaleString("en-US")} characters; pages hold ${PAGE.max} rows (${ROLE_PAGE.max} for roles and news). To add or fix data: how_to_contribute.`;

/** A fresh server per request: the transport is stateless and the data is shared through src/data's cache. */
export function createServer() {
  const server = new McpServer({ name: MCP_NAME, title: `${SITE_NAME} startup tracker`, version: "2.0.0" }, { instructions: `${SITE_NAME}: read-only open data on venture-backed startups, their funding rounds, investors and founders. ${FLOW}` });

  server.registerTool(
    "list_categories",
    {
      title: "List categories",
      description: `Step 1 (browse). Every category: id, name, short label, counts (active, tracked, exited) and its most common tags with counts. Use the ids and tags as filters in list_startups, list_rounds and list_investors. ${CONVENTIONS}`,
      inputSchema: { tags: z.number().int().min(0).max(30).default(10).describe("Top tags per category") },
      annotations: { title: "List categories", ...READ_ONLY },
    },
    (a) => run(() => listCategories(a)),
  );

  server.registerTool(
    "list_startups",
    {
      title: "List startups",
      description: "Step 2 (filter). Startups matching every filter given, ranked, paginated. Default rows are compact: id, name, one_liner, stage, raised_usd_m; add columns with `fields` (`sources` adds the source URL of each fact). Default status is active; tier tracked = fully sourced profile meeting the inclusion rules, discovered = found and sourced but not yet enriched. `investor` matches any round participant or accelerator program (an investor's whole portfolio). Pass next_cursor back with the same filters for the next page. Then get_startup for one company.",
      inputSchema: {
        category: z.string().max(80).optional().describe("Category id from list_categories"),
        tag: z.string().max(60).optional().describe("Exact tag, e.g. \"inference\""),
        stage: z.array(z.enum(STARTUP_STAGES)).max(9).optional().describe("Current stage, any of"),
        region: z.enum(REGIONS).optional().describe("Derived from HQ"),
        hq: z.string().max(80).optional().describe("Text in the HQ, e.g. \"London\" or \"Texas\""),
        founded_min: z.number().int().min(1900).max(2100).optional(),
        founded_max: z.number().int().min(1900).max(2100).optional(),
        raised_min: z.number().min(0).optional().describe("Total raised at least, US$M"),
        raised_max: z.number().min(0).optional().describe("Total raised at most, US$M (unknown totals excluded)"),
        valuation_min: z.number().min(0).optional().describe("Latest valuation at least, US$M"),
        valuation_max: z.number().min(0).optional().describe("Latest valuation at most, US$M (unknown excluded)"),
        last_round_from: date.optional().describe("Latest round on or after: YYYY, YYYY-MM or YYYY-MM-DD"),
        last_round_to: date.optional().describe("Latest round on or before (whole period)"),
        investor: z.string().max(120).optional().describe("Investor or person id: startups it backed"),
        investor_led: z.boolean().optional().describe("With investor: only rounds it led"),
        tier: z.enum(["tracked", "discovered"]).optional(),
        status: z.enum(["active", "exited", "all"]).default("active").describe("exited = acquired, public or shut down"),
        has_open_roles: z.boolean().optional().describe("Hiring now (public job board)"),
        role_function: z.enum(ROLE_CATEGORIES).optional().describe("Hiring for this job function"),
        query: z.string().max(200).optional().describe(`Keywords in name, one-liner, tags or description. ${MATCH_DOC}`),
        match: z.enum(["all", "any"]).default("all").describe("all = every keyword; any = at least one (pass synonyms), ranked by how many match"),
        sort: z.enum(STARTUP_SORTS).optional().describe("relevance (default with query) · rank (default: tracked first, by raised) · raised · latest_round · valuation · founded (newest) · name"),
        fields: z.array(z.enum(STARTUP_FIELDS)).max(STARTUP_FIELDS.length).optional().describe("Extra columns per row"),
        limit: limit(PAGE.default, PAGE.max),
        cursor,
      },
      annotations: { title: "List startups", ...READ_ONLY },
    },
    (a) => run(() => listStartups(a)),
  );

  server.registerTool(
    "list_rounds",
    {
      title: "List rounds",
      description: `Step 2 (filter). Funding rounds, newest first (or largest with sort amount), paginated. Rows: startup_id, startup, round, date, amount_usd_m, source_url; add valuation, leads, investors (ids), category or confidence with \`fields\`. Filter by date range, round type, amount, investor (optionally only rounds it led), one startup, or the company's category, tag, region, HQ or keywords. ${CONVENTIONS}`,
      inputSchema: {
        from: date.optional().describe("Earliest date: YYYY, YYYY-MM or YYYY-MM-DD"),
        to: date.optional().describe("Latest date, inclusive of the whole period"),
        category: z.string().max(80).optional().describe("Category id"),
        tag: z.string().max(60).optional().describe("Company tag, exact"),
        region: z.enum(REGIONS).optional().describe("Company region, derived from HQ"),
        hq: z.string().max(80).optional().describe("Text in the company HQ"),
        query: z.string().max(200).optional().describe(`Keywords about the company. ${MATCH_DOC}`),
        match: z.enum(["all", "any"]).default("all"),
        round: z.array(z.enum(ROUND_TYPES)).max(ROUND_TYPES.length).optional().describe("Round types, any of"),
        investor: z.string().max(120).optional().describe("Investor or person id that took part"),
        investor_led: z.boolean().optional().describe("With investor: only rounds it led"),
        startup: z.string().max(120).optional().describe("One startup's id"),
        amount_min: z.number().min(0).optional().describe("US$M"),
        amount_max: z.number().min(0).optional().describe("US$M (undisclosed amounts excluded)"),
        sort: z.enum(["date", "amount"]).default("date"),
        fields: z.array(z.enum(ROUND_FIELDS)).max(ROUND_FIELDS.length).optional().describe("Extra columns per row"),
        limit: limit(PAGE.default, PAGE.max),
        cursor,
      },
      annotations: { title: "List rounds", ...READ_ONLY },
    },
    (a) => run(() => listRounds(a)),
  );

  server.registerTool(
    "list_investors",
    {
      title: "List investors",
      description: "Step 2 (filter). Investing organisations (funds, corporates, accelerators, studios…), paginated. Rows: id, name, type, portfolio (startups backed in tracked rounds or programs), leads (startups it led a round in); add columns with `fields`. `category` = sectors it backs (computed from its portfolio, or its stated thesis); `stage` = round types it joined or states in its thesis. Angels are people: use search type person. Then get_investor, or list_startups {investor} for its full portfolio.",
      inputSchema: {
        type: z.array(z.enum(INVESTOR_TYPES)).max(INVESTOR_TYPES.length).optional().describe("Investor types, any of"),
        category: z.string().max(80).optional().describe("Category id it backs"),
        stage: z.string().max(40).optional().describe("Round type it invests in, e.g. \"Seed\" or \"Series A\""),
        hq: z.string().max(80).optional().describe("Text in the HQ"),
        tier_max: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional().describe("Reputation tier at most (1 = on a curated ranking)"),
        min_portfolio: z.number().int().min(0).optional(),
        query: z.string().max(200).optional().describe("Text in the name"),
        sort: z.enum(INVESTOR_SORTS).default("portfolio").describe("portfolio · leads · recent (latest deal) · tier · name"),
        fields: z.array(z.enum(INVESTOR_FIELDS)).max(INVESTOR_FIELDS.length).optional().describe("Extra columns per row"),
        limit: limit(PAGE.default, PAGE.max),
        cursor,
      },
      annotations: { title: "List investors", ...READ_ONLY },
    },
    (a) => run(() => listInvestors(a)),
  );

  server.registerTool(
    "list_roles",
    {
      title: "List roles",
      description: `Step 2 (filter). Open jobs across startups, from their public job boards, paginated (up to ${ROLE_PAGE.max} short rows a page). Rows: title, company_id, company, stage, function, seniority, location, remote, first_seen, url (the posting: its own source). Filter by job (function, seniority, title keywords, location, remote, posted since) and by company (stage, category, tag, region, one startup). seniority is a hint read from the title only: intern, entry (new grad, junior, associate, "Engineer I"), senior, or unspecified; most titles state no level, so for new-grad searches also scan unspecified rows and judge the titles yourself. The first page adds by_seniority and by_function counts for the whole result.`,
      inputSchema: {
        function: z.array(z.enum(ROLE_CATEGORIES)).max(ROLE_CATEGORIES.length).optional().describe("Job functions, any of"),
        seniority: z.array(z.enum(SENIORITIES)).max(SENIORITIES.length).optional().describe("Seniority hints, any of (from the title)"),
        query: z.string().max(200).optional().describe(`Keywords in the job title. ${MATCH_DOC}`),
        match: z.enum(["all", "any"]).default("all"),
        location: z.string().max(80).optional().describe("Text in the job location, e.g. \"New York\", \"London\" or \"Remote\""),
        remote: z.boolean().optional(),
        posted_from: date.optional().describe("First seen on or after: YYYY, YYYY-MM or YYYY-MM-DD"),
        stage: z.array(z.enum(STARTUP_STAGES)).max(9).optional().describe("Company's current stage, any of"),
        category: z.string().max(80).optional().describe("Company category id"),
        tag: z.string().max(60).optional().describe("Company tag, exact"),
        region: z.enum(REGIONS).optional().describe("Company region, derived from HQ"),
        startup: z.string().max(120).optional().describe("One startup's id"),
        sort: z.enum(["rank", "newest"]).default("rank").describe("rank (biggest companies first) · newest (first seen)"),
        fields: z.array(z.enum(ROLE_FIELDS)).max(ROLE_FIELDS.length).optional().describe("Extra columns per row"),
        limit: limit(ROLE_PAGE.default, ROLE_PAGE.max),
        cursor,
      },
      annotations: { title: "List roles", ...READ_ONLY },
    },
    (a) => run(() => listRoles(a)),
  );

  server.registerTool(
    "list_news",
    {
      title: "List news",
      description: `Step 2 (filter). News and media about startups, newest first, paginated (up to ${NEWS_PAGE.max} rows a page). Rows: startup_id, startup, date, headline, outlet, kind (news = feed coverage, media = press, podcasts, talks; type says which), url (the article: its own source). Filter by kind, date range, headline keywords, or by company (stage, category, tag, region, one startup). Use it for "what is happening in robotics" or "recent coverage of X".`,
      inputSchema: {
        kind: z.enum(["news", "media", "all"]).default("all"),
        query: z.string().max(200).optional().describe(`Keywords in the headline. ${MATCH_DOC}`),
        match: z.enum(["all", "any"]).default("all"),
        from: date.optional().describe("Earliest date: YYYY, YYYY-MM or YYYY-MM-DD"),
        to: date.optional().describe("Latest date, inclusive of the whole period"),
        stage: z.array(z.enum(STARTUP_STAGES)).max(9).optional().describe("Company's current stage, any of"),
        category: z.string().max(80).optional().describe("Company category id"),
        tag: z.string().max(60).optional().describe("Company tag, exact"),
        region: z.enum(REGIONS).optional().describe("Company region, derived from HQ"),
        startup: z.string().max(120).optional().describe("One startup's id"),
        limit: limit(NEWS_PAGE.default, NEWS_PAGE.max),
        cursor,
      },
      annotations: { title: "List news", ...READ_ONLY },
    },
    (a) => run(() => listNews(a)),
  );

  server.registerTool(
    "search",
    {
      title: "Search",
      description: "Find a startup, investor or person by name or keyword when you don't have its id. Name matches rank first; keywords match whole words. Returns type, id, name and a one-line description; pass the id to get_startup, get_investor or get_person, or as a filter to the list tools.",
      inputSchema: {
        query: z.string().min(1).max(200).describe("Name or keywords, e.g. \"Sequoia\" or \"vector database\""),
        type: z.enum(["any", "startup", "investor", "person"]).default("any"),
        limit: limit(10, 25),
        cursor,
      },
      annotations: { title: "Search", ...READ_ONLY },
    },
    (a) => run(() => search(a)),
  );

  server.registerTool(
    "get_startup",
    {
      title: "Get startup",
      description: `Step 3 (fetch). One startup by id (renamed ids are followed). Sections: profile (one-liner, description, category, tags, founded, HQ, stage, status, raised, valuation, links, exit, latest headcount, open-role count, source_url + per-field field_sources), people (founders and team, each with source_url), rounds (every round with lead and other investors and source_url), programs (accelerators), roles (first 100 open jobs with posting URLs and a seniority hint; all via list_roles), news (newest ${DOSSIER_NEWS} news links; all via list_news), media (press, podcasts, talks), headcount (dated history, sourced), sources (every cited document). Default: profile, people, rounds, programs. Ask only for what you need.`,
      inputSchema: { id, sections: z.array(z.enum(STARTUP_SECTIONS)).max(STARTUP_SECTIONS.length).optional().describe("Default: profile, people, rounds, programs") },
      annotations: { title: "Get startup", ...READ_ONLY },
    },
    (a) => run(() => getStartupDossier(a)),
  );

  server.registerTool(
    "get_investor",
    {
      title: "Get investor",
      description: "Step 3 (fetch). One investing organisation by id. Sections: profile (type, description, HQ, AUM, reputation tier, thesis, funds, programs, source_url), team (partners, ids for get_person), stats (portfolio and lead counts, category mix, stages, top co-investors, exits; computed from rounds), portfolio (startups and the rounds it joined, each with source_url; first `limit`), alumni (accelerator batches), media (news, podcasts, talks with links), sources. Default: profile, team, stats, portfolio. Page the full portfolio with list_startups {investor: id}.",
      inputSchema: {
        id,
        sections: z.array(z.enum(INVESTOR_SECTIONS)).max(INVESTOR_SECTIONS.length).optional().describe("Default: profile, team, stats, portfolio"),
        limit: z.number().int().min(1).max(100).default(25).describe("Max portfolio companies and alumni"),
      },
      annotations: { title: "Get investor", ...READ_ONLY },
    },
    (a) => run(() => getInvestorProfile(a)),
  );

  server.registerTool(
    "get_person",
    {
      title: "Get person",
      description: "Step 3 (fetch). Public professional profile of a founder, angel or investor partner by id. Sections: profile (headline, location, links), companies (roles at tracked startups), experience, education, affiliations (investor roles), deals (personal angel investments with round source_url), cofounders (people they founded a tracked startup with), coinvestors (investors in the same rounds), media (talks, podcasts, press with links), sources. Default: all but sources.",
      inputSchema: { id, sections: z.array(z.enum(PERSON_SECTIONS)).max(PERSON_SECTIONS.length).optional().describe("Default: all but sources") },
      annotations: { title: "Get person", ...READ_ONLY },
    },
    (a) => run(() => getPersonProfile(a)),
  );

  server.registerTool(
    "how_to_contribute",
    {
      title: "How to contribute",
      description: `The contribution guide for agents (Markdown): Rule Zero (every fact needs a source URL and retrieved date, nothing from memory), repo layout, inclusion rules and tiers, research order, checking existing data and candidates, editing YAML against the schema, and submitting by pull request or issue form. Also at ${page("/contribute.md")}.`,
      inputSchema: {},
      annotations: { title: "How to contribute", ...READ_ONLY },
    },
    async () => ({ content: [{ type: "text" as const, text: CONTRIBUTE_GUIDE }] }),
  );

  server.registerResource("contribute-guide", page("/contribute.md"), { title: "How to contribute", description: "Contribution guide for agents", mimeType: "text/markdown" }, async (uri) => ({ contents: [{ uri: uri.href, mimeType: "text/markdown", text: CONTRIBUTE_GUIDE }] }));

  return server;
}
