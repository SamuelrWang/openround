/**
 * The one data access module. Reads the YAML in data/ once per process (at build time), validates it,
 * and joins it into view models. Invalid data throws, so a bad change fails the build and the last
 * good deploy stays up. Pages call these functions only.
 */
import { STARTUP_STAGES } from "./schema";
import { formatIssue, loadStore, type Store } from "./store";
import type { Article, Category, Confidence, FundingRound, Hue, Investor, InvestorType, SearchItem, Source, Stage, Startup } from "./types";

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
  investors: Investor[];
}

let cache: Promise<Db> | null = null;

function build(store: Store): Db {
  const categories: Category[] = store.categories.map((c) => ({ slug: c.id, name: c.name, label: c.label }));
  const investors = new Map<string, Investor>(store.investors.map((r) => [r.id, { slug: r.id, name: r.name, type: r.type as InvestorType, hue: hueOf(r.id), website: r.website ?? "" }]));

  const startups = store.startups.map((d): Startup => {
    const source = (k: string): Source => {
      const x = d.sources[k];
      return { id: `${d.id}:${k}`, url: x.url, title: x.title, publisher: x.publisher ?? "", kind: x.kind, published: x.published ?? "", retrieved: x.retrieved };
    };
    const rounds: FundingRound[] = d.rounds
      .map((x) => ({
        id: `${d.id}:${x.round}:${x.date}`,
        round: x.round,
        date: x.date,
        amount: x.amount_usd_m ?? null,
        valuation: x.valuation_usd_m ?? null,
        basis: (x.valuation_basis ?? "") as FundingRound["basis"],
        participants: [...x.leads.map((id) => ({ investor: investors.get(id)!, lead: true })), ...x.investors.map((id) => ({ investor: investors.get(id)!, lead: false }))],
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

    const roleFile = store.roles.find((r) => r.startup === d.id);
    const newsFile = store.news.find((n) => n.startup === d.id);
    const news: Article[] = (newsFile?.items ?? []).map((n) => ({ date: n.date, headline: n.headline, outlet: n.outlet ?? "", url: n.url, type: "news" as const })).sort((a, b) => b.date.localeCompare(a.date));
    const media: Article[] = d.press.map((n) => ({ date: n.date, headline: n.headline, outlet: n.outlet ?? "", url: n.url, type: n.type })).sort((a, b) => b.date.localeCompare(a.date));

    const cited = new Set<string>([d.source, ...d.people.map((x) => x.source), ...d.rounds.map((x) => x.source), ...d.programs.map((x) => x.source), ...d.headcount.map((x) => x.source)]);

    return {
      slug: d.id,
      name: d.name,
      hue: hueOf(d.id),
      oneLiner: d.one_liner,
      description: d.description.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
      category: categories.find((c) => c.slug === d.category)!,
      tags: d.tags,
      founded: d.founded ? String(d.founded) : "",
      hq: d.hq ?? "",
      stage: d.stage as Stage,
      valuation: d.valuation_usd_m ?? null,
      raised: d.total_raised_usd_m ?? null,
      links: { website: d.links.website, careers: d.links.careers ?? "", x: d.links.x ?? "", linkedin: d.links.linkedin ?? "", instagram: d.links.instagram ?? "", github: d.links.github ?? "", youtube: d.links.youtube ?? "", other: d.links.other ?? [] },
      rounds,
      investors: [...inv.values()].sort((a, b) => b.led.length - a.led.length || b.rounds - a.rounds || a.investor.name.localeCompare(b.investor.name)),
      people: d.people.map((p) => ({ name: p.name, role: p.role, founder: p.founder, linkedin: p.linkedin ?? "", x: p.x ?? "" })).sort((a, b) => Number(b.founder) - Number(a.founder)),
      programs,
      roles: (roleFile?.roles ?? [])
        .filter((x) => x.status === "open")
        .map((x) => ({ title: x.title, team: x.team ?? "", location: x.location ?? "", remote: x.remote, url: x.url, firstSeen: x.first_seen }))
        .sort((a, b) => b.firstSeen.localeCompare(a.firstSeen) || a.title.localeCompare(b.title)),
      closedRoles: (roleFile?.roles ?? []).filter((x) => x.status === "closed").length,
      news,
      media,
      headcount: d.headcount.map((h) => ({ date: h.date, count: h.count, source: source(h.source) })).sort((a, b) => a.date.localeCompare(b.date)),
      sources: [...cited].map(source).sort((a, b) => (b.published || b.retrieved).localeCompare(a.published || a.retrieved)),
      lastVerified: d.last_verified,
    };
  });

  return { categories, startups, investors: [...investors.values()] };
}

function db(): Promise<Db> {
  cache ??= Promise.resolve().then(() => {
    const { store, errors } = loadStore();
    if (errors.length) throw new Error(`data/ has ${errors.length} errors (run npm run data:check):\n${errors.slice(0, 10).map(formatIssue).join("\n")}`);
    return build(store);
  });
  return cache;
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
export async function getStartup(slug: string) {
  return (await db()).startups.find((s) => s.slug === slug);
}
export async function startupsIn(category: string) {
  return (await db()).startups.filter((s) => s.category.slug === category).sort((a, b) => (b.valuation ?? -1) - (a.valuation ?? -1));
}
export async function getInvestors() {
  return (await db()).investors;
}
export async function getInvestor(slug: string) {
  const d = await db();
  const investor = d.investors.find((i) => i.slug === slug);
  if (!investor) return undefined;
  const portfolio = d.startups
    .map((s) => ({ startup: s, entry: s.investors.find((x) => x.investor.slug === slug), rounds: s.rounds.filter((r) => r.participants.some((p) => p.investor.slug === slug)), programs: s.programs.filter((p) => p.investor.slug === slug) }))
    .filter((x) => x.entry);
  return { investor, portfolio };
}

export interface CategorySummary {
  category: Category;
  count: number;
  /** $M */
  raised: number;
  mix: { early: number; growth: number; late: number };
  top: Startup[];
}
export function summarize(category: Category, all: Startup[]): CategorySummary {
  const inCat = all.filter((s) => s.category.slug === category.slug).sort((a, b) => (b.valuation ?? -1) - (a.valuation ?? -1));
  const tier = (s: Startup) => STARTUP_STAGES.indexOf(s.stage);
  return {
    category,
    count: inCat.length,
    raised: inCat.reduce((a, c) => a + (c.raised ?? 0), 0),
    mix: { early: inCat.filter((s) => tier(s) <= 1).length, growth: inCat.filter((s) => tier(s) >= 2 && tier(s) <= 3).length, late: inCat.filter((s) => tier(s) >= 4).length },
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
  return (await db()).startups.filter((x) => x.slug !== s.slug && (x.category.slug === s.category.slug || x.tags.some((t) => s.tags.includes(t)))).slice(0, n);
}

/** Everything the search box can find. Written to public/search-index.json before each build. */
export async function searchIndex(): Promise<SearchItem[]> {
  const d = await db();
  const items: SearchItem[] = [];
  for (const s of d.startups) {
    items.push({ type: "startup", title: s.name, sub: s.oneLiner, href: `/s/${s.slug}`, terms: [s.name, s.oneLiner, s.category.name, ...s.tags].join(" ").toLowerCase(), hue: s.hue });
    for (const p of s.people) items.push({ type: "person", title: p.name, sub: `${p.role} · ${s.name}`, href: `/s/${s.slug}`, terms: [p.name, p.role, s.name].join(" ").toLowerCase() });
  }
  const counts = new Map(d.categories.map((c) => [c.slug, d.startups.filter((s) => s.category.slug === c.slug).length]));
  for (const c of d.categories) items.push({ type: "category", title: c.name, sub: `${counts.get(c.slug)} tracked · ${c.label}`, href: `/c/${c.slug}`, terms: [c.name, c.label].join(" ").toLowerCase() });
  for (const i of d.investors) items.push({ type: "investor", title: i.name, sub: INVESTOR_LABEL[i.type], href: `/i/${i.slug}`, terms: i.name.toLowerCase(), hue: i.hue });
  return items;
}

export const INVESTOR_LABEL: Record<InvestorType, string> = { vc: "Fund", angel: "Angel", accelerator: "Accelerator", incubator: "Incubator", corporate: "Corporate", other: "Other" };
