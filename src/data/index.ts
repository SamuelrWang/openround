/**
 * The one data access module. Reads the YAML in data/ once per process (at build time), validates it,
 * and joins it into view models. Invalid data throws, so a bad change fails the build and the last
 * good deploy stays up. Pages call these functions only.
 */
import { existsSync, readFileSync, watch } from "node:fs";
import { join } from "node:path";
import { STARTUP_STAGES } from "./schema";
import { totalRaisedUsdM } from "./inclusion";
import { roleCategory, roleLocations } from "./role-category";
import { logoPath } from "./blank-logos";
import { exitLabel, stageOf } from "./status";
import { formatIssue, loadStore, SNAPSHOT, type Store } from "./store";
import { SHOW_NEWS } from "../config";
import type { SourceDoc } from "./files";
import type { Article, Category, Confidence, Deal, FundingRound, Hue, Investor, InvestorProfile, InvestorType, MediaItem, PersonProfile, SearchItem, Source, Startup } from "./types";

export * from "./types";

const HUES: Hue[] = ["ink", "coral", "black", "sky", "green", "pink", "well"];
function hueOf(s: string): Hue {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length];
}

interface Db {
  categories: Category[];
  startups: Startup[];
  /** Organisations only. */
  investors: Investor[];
  people: PersonProfile[];
  investorProfiles: InvestorProfile[];
  startupBySlug: Map<string, Startup>;
  investorProfileBySlug: Map<string, InvestorProfile>;
  personBySlug: Map<string, PersonProfile>;
  /** The raw validated files, for the downloads. */
  store: Store;
}

const toSource = (prefix: string, sources: Record<string, SourceDoc>) => (k: string): Source => {
  const x = sources[k];
  return { id: `${prefix}:${k}`, url: x.url, title: x.title, publisher: x.publisher ?? "", kind: x.kind, published: x.published ?? "", retrieved: x.retrieved };
};
const byDate = (a: Source, b: Source) => (b.published || b.retrieved).localeCompare(a.published || a.retrieved);
const linksOf = (l: { website?: string; x?: string; linkedin?: string; github?: string; youtube?: string }) => ({ website: l.website ?? "", x: l.x ?? "", linkedin: l.linkedin ?? "", github: l.github ?? "", youtube: l.youtube ?? "" });

/** Count co-participants across deals, excluding the subject. */
function coCount(deals: Deal[], self: string) {
  const m = new Map<string, { investor: Investor; count: number }>();
  for (const d of deals)
    for (const p of d.round.participants) {
      if (p.investor.slug === self) continue;
      const e = m.get(p.investor.slug) ?? { investor: p.investor, count: 0 };
      e.count++;
      m.set(p.investor.slug, e);
    }
  return [...m.values()].sort((a, b) => b.count - a.count || a.investor.name.localeCompare(b.investor.name));
}

let cache: Promise<Db> | null = null;

function build(store: Store): Db {
  const categories: Category[] = store.categories.map((c) => ({ slug: c.id, name: c.name, label: c.label }));
  const investors = new Map<string, Investor>(store.investors.map((r) => [r.id, { slug: r.id, name: r.name, type: r.type as InvestorType, hue: hueOf(r.id), href: `/investors/${r.id}`, logo: logoPath(r.logo) }]));
  const personRefs = new Map<string, Investor>(store.people.map((r) => [r.id, { slug: r.id, name: r.name, type: "person" as const, hue: hueOf(r.id), href: `/people/${r.id}`, logo: null }]));
  const participant = (id: string) => investors.get(id) ?? personRefs.get(id)!;
  // Lookups by id, built once: the data has thousands of startups, so nothing below may scan it per item.
  const personDocs = new Map(store.people.map((p) => [p.id, p]));
  const roleFiles = new Map(store.roles.map((r) => [r.startup, r]));
  const newsFiles = new Map(store.news.map((n) => [n.startup, n]));

  const startups = store.startups.map((d): Startup => {
    const source = toSource(d.id, d.sources);
    const rounds: FundingRound[] = d.rounds
      .map((x) => ({
        id: `${d.id}:${x.round}:${x.date}`,
        round: x.round,
        date: x.date,
        amount: x.amount_usd_m ?? null,
        valuation: x.valuation_usd_m ?? null,
        basis: (x.valuation_basis ?? "") as FundingRound["basis"],
        participants: [...x.leads.map((id) => ({ investor: participant(id), lead: true })), ...x.investors.map((id) => ({ investor: participant(id), lead: false }))],
        source: source(x.source),
        confidence: x.confidence as Confidence,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    const inv = new Map<string, { investor: Investor; rounds: number; led: string[] }>();
    for (const rd of rounds)
      for (const p of rd.participants) {
        const e = inv.get(p.investor.slug) ?? { investor: p.investor, rounds: 0, led: [] };
        e.rounds++;
        if (p.lead) e.led.push(rd.round);
        inv.set(p.investor.slug, e);
      }
    const programs = d.programs.map((p) => ({ investor: investors.get(p.program)!, batch: p.batch ?? "", year: p.year ? String(p.year) : "" }));
    for (const p of programs) if (!inv.has(p.investor.slug)) inv.set(p.investor.slug, { investor: p.investor, rounds: 0, led: [] });

    const roleFile = roleFiles.get(d.id);
    const newsFile = newsFiles.get(d.id);
    const news: Article[] = (SHOW_NEWS ? (newsFile?.items ?? []) : []).map((n) => ({ date: n.date, headline: n.headline, outlet: n.outlet ?? "", url: n.url, type: "news" as const })).sort((a, b) => b.date.localeCompare(a.date));
    const media: Article[] = d.press.map((n) => ({ date: n.date, headline: n.headline, outlet: n.outlet ?? "", url: n.url, type: n.type })).sort((a, b) => b.date.localeCompare(a.date));

    const cited = new Set<string>([d.source, ...d.people.map((x) => x.source), ...d.rounds.map((x) => x.source), ...d.programs.map((x) => x.source), ...d.headcount.map((x) => x.source)]);

    return {
      slug: d.id,
      name: d.name,
      hue: hueOf(d.id),
      oneLiner: d.one_liner,
      description: (d.description ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
      category: categories.find((c) => c.slug === d.category)!,
      tags: d.tags,
      founded: d.founded ? String(d.founded) : "",
      hq: d.hq ?? "",
      stage: d.tier === "tracked" ? stageOf(d.stage, rounds) : (d.stage ?? "Undisclosed"),
      tier: d.tier,
      foundVia: (d.found_via ?? []).map((v) => ({ label: v.label, url: v.url, retrieved: v.retrieved })),
      review: d.review ?? [],
      status: d.status,
      logo: logoPath(d.logo),
      exit: d.exit ? { date: d.exit.date, note: d.exit.note, source: source(d.exit.source) } : null,
      valuation: d.valuation_usd_m ?? null,
      raised: d.total_raised_usd_m ?? (rounds.some((r) => r.amount !== null) ? totalRaisedUsdM(null, rounds.map((r) => r.amount)) : null),
      raisedSummed: d.total_raised_usd_m === undefined && rounds.some((r) => r.amount !== null),
      links: { website: d.links.website, careers: d.links.careers ?? "", x: d.links.x ?? "", linkedin: d.links.linkedin ?? "", instagram: d.links.instagram ?? "", github: d.links.github ?? "", youtube: d.links.youtube ?? "", other: d.links.other ?? [] },
      rounds,
      investors: [...inv.values()].sort((a, b) => b.led.length - a.led.length || b.rounds - a.rounds || a.investor.name.localeCompare(b.investor.name)),
      people: d.people.map((p) => {
        const doc = personDocs.get(p.person);
        return { slug: p.person, name: personRefs.get(p.person)!.name, role: p.role, founder: p.founder, hue: personRefs.get(p.person)!.hue, x: doc?.links.x ?? "", linkedin: doc?.links.linkedin ?? "" };
      }).sort((a, b) => Number(b.founder) - Number(a.founder)),
      programs,
      roles: (roleFile?.roles ?? [])
        .filter((x) => x.status === "open")
        .map((x) => ({ title: x.title, team: (x.team ?? "").replace(/ Department$/, ""), location: x.location ?? "", remote: x.remote, url: x.url, firstSeen: x.first_seen, category: x.category ?? roleCategory(x.title, x.team), locations: roleLocations(x.location ?? "", x.remote) }))
        .sort((a, b) => b.firstSeen.localeCompare(a.firstSeen) || a.title.localeCompare(b.title)),
      closedRoles: (roleFile?.roles ?? []).filter((x) => x.status === "closed").length,
      news,
      media,
      headcount: d.headcount.map((h) => ({ date: h.date, count: h.count, source: source(h.source) })).sort((a, b) => a.date.localeCompare(b.date)),
      sources: [...cited].map(source).sort(byDate),
      lastVerified: d.last_verified,
      missing: missingOf(d, rounds.length + programs.length),
    };
  });

  const dealIndex = new Map<string, Deal[]>();
  for (const s of startups)
    for (const round of s.rounds)
      for (const p of round.participants) {
        const list = dealIndex.get(p.investor.slug) ?? [];
        if (!list.some((x) => x.round === round)) list.push({ startup: s, round, lead: p.lead });
        dealIndex.set(p.investor.slug, list);
      }
  for (const list of dealIndex.values()) list.sort((a, b) => b.round.date.localeCompare(a.round.date));
  const dealsOf = (id: string): Deal[] => dealIndex.get(id) ?? [];
  const membership = new Map<string, { startup: Startup; role: string; founder: boolean; from: string; to: string }[]>();
  const viewById = new Map(startups.map((s) => [s.slug, s]));
  for (const doc of store.startups)
    for (const p of doc.people) membership.set(p.person, [...(membership.get(p.person) ?? []), { startup: viewById.get(doc.id)!, role: p.role, founder: p.founder, from: p.from ?? "", to: p.to ?? "" }]);
  const alumniIndex = new Map<string, { startup: Startup; batch: string; year: string }[]>();
  for (const s of startups) for (const p of s.programs) alumniIndex.set(p.investor.slug, [...(alumniIndex.get(p.investor.slug) ?? []), { startup: s, batch: p.batch, year: p.year }]);
  const teamIndex = new Map<string, { person: Investor; role: string; focus: string }[]>();
  for (const p of store.people) for (const a of p.affiliations) teamIndex.set(a.investor, [...(teamIndex.get(a.investor) ?? []), { person: personRefs.get(p.id)!, role: a.role, focus: a.focus ?? "" }]);
  const mediaOf = (m: { date: string; title: string; outlet?: string; url: string; type: string }[]): MediaItem[] => m.map((x) => ({ date: x.date, title: x.title, outlet: x.outlet ?? "", url: x.url, type: x.type })).sort((a, b) => b.date.localeCompare(a.date));

  const people: PersonProfile[] = store.people.map((d) => {
    const src = toSource(`person:${d.id}`, d.sources);
    const companies = membership.get(d.id) ?? [];
    const deals = dealsOf(d.id);
    const cofounders = companies.flatMap((c) => c.startup.people.filter((p) => p.slug !== d.id && p.founder).map((p) => ({ person: personRefs.get(p.slug)!, startup: c.startup })));
    return {
      slug: d.id,
      name: d.name,
      hue: hueOf(d.id),
      headline: d.headline,
      location: d.location ?? "",
      links: linksOf(d.links),
      companies,
      experience: d.experience.map((e) => ({ org: e.org, role: e.role, from: e.from ?? "", to: e.to ?? "", outcome: e.outcome ?? "", source: src(e.source) })),
      education: d.education.map((e) => ({ school: e.school, degree: e.degree ?? "", year: e.year ? String(e.year) : "", source: src(e.source) })),
      affiliations: d.affiliations.map((a) => ({ investor: investors.get(a.investor)!, role: a.role, from: a.from ?? "", to: a.to ?? "", source: src(a.source) })),
      deals,
      cofounders,
      coinvestors: coCount(deals, d.id),
      media: mediaOf(d.media),
      sources: Object.keys(d.sources).map(src).sort(byDate),
    };
  });

  const investorProfiles: InvestorProfile[] = store.investors.map((d) => {
    const src = toSource(`investor:${d.id}`, d.sources);
    const deals = dealsOf(d.id);
    const backed = [...new Map(deals.map((x) => [x.startup.slug, x.startup])).values()];
    const alumni = alumniIndex.get(d.id) ?? [];
    const mixMap = new Map<string, number>();
    for (const s of [...backed, ...alumni.map((a) => a.startup)].filter((x, i, a) => a.indexOf(x) === i)) mixMap.set(s.category.slug, (mixMap.get(s.category.slug) ?? 0) + 1);
    return {
      investor: investors.get(d.id)!,
      type: d.type,
      hq: d.hq ?? "",
      founded: d.founded ? String(d.founded) : "",
      aum: d.aum_usd_m ?? null,
      tier: d.reputation_tier ?? null,
      links: linksOf(d.links),
      oneLiner: d.one_liner ?? "",
      description: (d.description ?? "").split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean),
      offices: d.offices,
      thesis: d.thesis ? { stages: d.thesis.stages, checkMin: d.thesis.check_min_usd_m ?? null, checkMax: d.thesis.check_max_usd_m ?? null, sweetSpot: d.thesis.sweet_spot ?? "", leadStyle: d.thesis.lead_style ?? "", sectors: d.thesis.sectors, geography: d.thesis.geography ?? "", categories: d.thesis.categories.map((c) => categories.find((x) => x.slug === c)!) } : null,
      pitch: d.pitch ? { how: d.pitch.how, url: d.pitch.url ?? "" } : null,
      funds: d.funds.map((f) => ({ name: f.name, vintage: f.vintage ? String(f.vintage) : "", size: f.size_usd_m ?? null, focus: f.focus ?? "" })).sort((a, b) => b.vintage.localeCompare(a.vintage)),
      program: d.program ? { terms: d.program.terms, applicationUrl: d.program.application_url ?? "", nextDeadline: d.program.next_deadline ?? "" } : null,
      programs: d.programs.map((x) => ({ name: x.name, kind: x.kind, about: x.about, terms: x.terms ?? "", length: x.length ?? "", cohort: x.cohort ?? "", deadline: x.deadline ?? "", url: x.url ?? "" })),
      batches: d.batches.map((b) => ({ name: b.name, start: b.start ?? "", end: b.end ?? "", size: b.size ?? null })),
      team: teamIndex.get(d.id) ?? [],
      deals,
      alumni,
      coinvestors: coCount(deals, d.id),
      categoryMix: [...mixMap.entries()].map(([c, count]) => ({ category: categories.find((x) => x.slug === c)!, count })).sort((a, b) => b.count - a.count),
      exits: backed.filter((s) => exitLabel(s) !== null),
      media: mediaOf(d.press),
      sources: Object.keys(d.sources).map(src).sort(byDate),
    };
  });

  return {
    categories,
    startups,
    investors: [...investors.values()],
    people,
    investorProfiles,
    startupBySlug: viewById,
    investorProfileBySlug: new Map(investorProfiles.map((p) => [p.investor.slug, p])),
    personBySlug: new Map(people.map((p) => [p.slug, p])),
    store,
  };
}

/**
 * In development the data can change under a running server. One file watcher on data/ marks the parsed
 * data stale; the next request rebuilds it, at most once a minute while files keep changing
 * (a collector writing thousands of files must not force a rebuild on every request). Production builds
 * never watch: they read data/ once.
 */
const REBUILD_MS = 60_000;
/**
 * The watcher is shared through globalThis (one per process), but each module instance (route handlers and
 * pages are bundled separately) keeps its own cache, so it compares a shared version, never consumes a flag.
 */
type Watch = { version: number };
const g = globalThis as typeof globalThis & { __dataVersion?: Watch };
function watcher(): Watch | null {
  if (process.env.NODE_ENV !== "development") return null;
  if (!g.__dataVersion) {
    const state: Watch = { version: 0 };
    try {
      watch(join(process.cwd(), "data"), { recursive: true }, (_event, file) => {
        if (file && !String(file).startsWith("_staging")) state.version++;
      });
    } catch {
      // No watcher available: restart the dev server to reload data.
    }
    g.__dataVersion = state;
  }
  return g.__dataVersion;
}
let builtVersion = -1;
let builtAt = 0;

function db(): Promise<Db> {
  const w = watcher();
  if (w && w.version !== builtVersion && (builtVersion < 0 || Date.now() - builtAt > REBUILD_MS)) {
    builtVersion = w.version;
    builtAt = Date.now();
    cache = null;
  }
  cache ??= Promise.resolve().then(() => {
    // Production reads the prebuilt snapshot (validated by data:check in prebuild): ~0.2 s instead of ~14 s per process.
    if (process.env.NODE_ENV === "production" && existsSync(SNAPSHOT)) return build(JSON.parse(readFileSync(SNAPSHOT, "utf8")) as Store);
    const { store, errors } = loadStore();
    if (errors.length) throw new Error(`data/ has ${errors.length} errors (run npm run data:check):\n${errors.slice(0, 10).map(formatIssue).join("\n")}`);
    return build(store);
  });
  return cache;
}

/** The validated YAML as loaded, for exports. */
export async function getStore() {
  return (await db()).store;
}
/** The data's own date: the latest last_verified, so exports are deterministic (no clock reads during prerender). */
export async function dataDate() {
  return (await db()).store.startups.reduce((a, s) => (s.last_verified > a ? s.last_verified : a), "");
}

export async function getCategories() {
  return (await db()).categories;
}
export async function getCategory(slug: string) {
  return (await db()).categories.find((c) => c.slug === slug);
}
export async function getStartups() {
  return (await db()).startups;
}
/** Where an old startup slug now lives, if it was renamed. */
export async function redirectFor(slug: string) {
  const to = (await db()).store.redirects[slug];
  return to === undefined ? undefined : String(to);
}
export async function getStartup(slug: string) {
  return (await db()).startupBySlug.get(slug);
}
/** Rank: total raised, then the most recent round. */
const raisedOf = (s: Startup) => s.raised ?? 0;
/** Tracked before discovered; tracked by total raised then latest round; discovered by name. */
export const byRank = (a: Startup, b: Startup) =>
  (a.tier === b.tier ? 0 : a.tier === "tracked" ? -1 : 1) ||
  (a.tier === "discovered" ? a.name.localeCompare(b.name) : 0) ||
  raisedOf(b) - raisedOf(a) || (b.rounds[0]?.date ?? "").localeCompare(a.rounds[0]?.date ?? "");

/** A category's startups, ranked. Exited companies are returned separately. */
export async function startupsIn(category: string) {
  const all = (await db()).startups.filter((s) => s.category.slug === category).sort(byRank);
  return { active: all.filter((s) => s.status === "active"), exited: all.filter((s) => s.status !== "active") };
}
export async function getInvestors() {
  return (await db()).investors;
}
/** Every investing organisation's computed profile (the MCP server filters these). */
export async function getInvestorProfiles() {
  return (await db()).investorProfiles;
}
export async function getInvestor(slug: string) {
  return (await db()).investorProfileBySlug.get(slug);
}
export async function getPeople() {
  return (await db()).people;
}
export async function getPerson(slug: string) {
  return (await db()).personBySlug.get(slug);
}

export interface CategorySummary {
  category: Category;
  count: number;
  /** $M */
  raised: number;
  /** Stage mix of tracked startups only. */
  mix: { early: number; growth: number; late: number };
  tracked: number;
  top: Startup[];
}
export function summarize(category: Category, all: Startup[]): CategorySummary {
  const inCat = all.filter((s) => s.category.slug === category.slug && s.status === "active").sort(byRank);
  const tier = (s: Startup) => STARTUP_STAGES.indexOf(s.stage);
  return {
    category,
    count: inCat.length,
    raised: inCat.reduce((a, c) => a + raisedOf(c), 0),
    mix: (() => {
      const t = inCat.filter((s) => s.tier === "tracked");
      return { early: t.filter((s) => tier(s) <= 1).length, growth: t.filter((s) => tier(s) >= 2 && tier(s) <= 3).length, late: t.filter((s) => tier(s) >= 4 && tier(s) <= 7).length };
    })(),
    tracked: inCat.filter((s) => s.tier === "tracked").length,
    top: inCat.slice(0, 5),
  };
}

export async function latestRounds(n: number) {
  return (await db()).startups
    .flatMap((s) => s.rounds.map((round) => ({ startup: s, round })))
    .sort((a, b) => b.round.date.localeCompare(a.round.date))
    .slice(0, n);
}

export async function related(s: Startup, n: number) {
  return (await db()).startups.filter((x) => x.slug !== s.slug && (x.category.slug === s.category.slug || x.tags.some((t) => s.tags.includes(t)))).sort(byRank).slice(0, n);
}

/**
 * Everything the search box can find, in two halves: `core` (startups, categories, investors) at
 * /search-index.json and `people` (over half the bytes, loaded only when a query needs them) at
 * /search-people.json. `all` is both.
 */
export async function searchIndex(part: "core" | "people" | "all" = "all"): Promise<SearchItem[]> {
  const d = await db();
  const items: SearchItem[] = [];
  if (part !== "core") for (const p of d.people) items.push({ type: "person", title: p.name, sub: p.headline, href: `/people/${p.slug}`, terms: [p.name, p.headline, ...p.companies.map((c) => c.startup.name)].join(" ").toLowerCase(), hue: p.hue });
  if (part === "people") return items;
  for (const s of d.startups) {
    // Discovered entries stay light (name, one-liner, link): the browser builds their search terms.
    if (s.tier === "discovered") items.push({ type: "startup", title: s.name, sub: s.oneLiner, href: `/s/${s.slug}`, logo: s.logo ?? undefined });
    else items.push({ type: "startup", title: s.name, sub: s.oneLiner, href: `/s/${s.slug}`, terms: [s.name, s.oneLiner, s.category.name, ...s.tags].join(" ").toLowerCase(), hue: s.hue, logo: s.logo ?? undefined });
  }
  const listed = (s: Startup) => s.tier === "tracked" && s.status === "active";
  const counts = new Map(d.categories.map((c) => [c.slug, d.startups.filter((s) => s.category.slug === c.slug && s.status === "active").length]));
  for (const c of d.categories) items.push({ type: "category", title: c.name, sub: `${(counts.get(c.slug) ?? 0).toLocaleString("en-US")} startups · ${c.label}`, href: `/c/${c.slug}`, terms: [c.name, c.label].join(" ").toLowerCase() });
  for (const i of d.investorProfiles) {
    const backed = new Set(i.deals.filter((x) => listed(x.startup)).map((x) => x.startup.slug)).size;
    items.push({ type: "investor", title: i.investor.name, sub: [kindLabel(i.type), backed && `${backed} ${backed === 1 ? "startup" : "startups"}`].filter(Boolean).join(" · "), href: i.investor.href, terms: i.investor.name.toLowerCase(), hue: i.investor.hue, logo: i.investor.logo ?? undefined });
  }
  return items;
}

/**
 * What a startup's page still lacks, in the order a contributor should fill it: the core facts behind the
 * "Needs info" badge and the Missing card. Logo and social links are not core and never trigger the badge.
 */
export const CORE_FIELDS = ["About", "Founded", "Headquarters", "Founders", "Funding"] as const;
function missingOf(d: Store["startups"][number], fundingFacts: number): string[] {
  const out: string[] = [];
  if (!d.description?.trim()) out.push("About");
  if (d.founded === undefined) out.push("Founded");
  if (!d.hq) out.push("Headquarters");
  if (!d.people.some((p) => p.founder)) out.push("Founders");
  if (!fundingFacts) out.push("Funding");
  if (!d.links.x && !d.links.linkedin) out.push("Social links");
  return out;
}
/** Shows the badge: at least one core fact missing. */
export const needsInfo = (s: Pick<Startup, "missing">) => s.missing.some((m) => (CORE_FIELDS as readonly string[]).includes(m));

export const INVESTOR_LABEL: Record<InvestorType | "person", string> = { vc: "Venture fund", cvc: "Corporate", accelerator: "Accelerator", incubator: "Incubator", studio: "Studio", "family-office": "Family office", "angel-syndicate": "Angel syndicate", other: "Other", person: "Angel" };
/** An investor's kind for display; "other" says nothing, so it is left out (""). */
export const kindLabel = (type: InvestorType | "person") => (type === "other" ? "" : INVESTOR_LABEL[type]);
