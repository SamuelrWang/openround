/**
 * The one data access module. Pages call these functions only; swap the bodies for a database
 * query later and nothing else changes.
 */
import { CATEGORIES, INVESTORS, RAW, type RawStartup } from "./seed";
import { STAGES, type Category, type FundingRound, type Investor, type Stage, type Startup } from "./types";

export * from "./types";

const NOW = { y: 2026, m: 11 };

function slugify(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function monogram(name: string) {
  const w = name.split(/\s+/);
  return (w.length > 1 ? w[0][0] + w[1][0] : name.slice(0, 2)).toUpperCase();
}
function iso(totalMonths: number) {
  const y = Math.floor((totalMonths - 1) / 12);
  const m = totalMonths - y * 12;
  return `${y}-${String(m).padStart(2, "0")}`;
}

/** Priced rounds from pre-seed up to the current stage; amounts grow ~2.6x a step and sum to `raised`. */
function roundsFor(r: RawStartup, investors: Investor[]): FundingRound[] {
  const top = r.stage === "Public" || r.stage === "Acquired" ? STAGES.indexOf("Series D+") : STAGES.indexOf(r.stage);
  const stages = STAGES.slice(r.founded <= 2020 ? 0 : Math.max(0, top - 3), top + 1).filter((s) => s !== "Public" && s !== "Acquired") as Stage[];
  const weights = stages.map((_, i) => Math.pow(2.6, i));
  const total = weights.reduce((a, c) => a + c, 0);
  const h = hash(r.name);
  const end = NOW.y * 12 + NOW.m - 1 - (h % 10);
  const start = r.founded * 12 + 3;
  const span = Math.max(stages.length - 1, end - start);
  return stages
    .map((stage, i) => {
      const at = stages.length === 1 ? end : Math.round(start + (span * i) / (stages.length - 1));
      const lead = investors[(i + h) % investors.length];
      const participants = investors.filter((x, k) => x !== lead && (k + i + h) % 3 !== 0);
      const raw = (r.raised * weights[i]) / total;
      const amount = raw >= 10 ? Math.round(raw) : Math.max(0.5, Math.round(raw * 2) / 2);
      return { stage, date: iso(Math.min(at, end)), amount, lead, participants };
    })
    .reverse();
}

function build(r: RawStartup): Startup {
  const h = hash(r.name);
  const n = 3 + (h % 4);
  const investors = Array.from({ length: n }, (_, i) => INVESTORS[(h + i * 5) % INVESTORS.length]).filter((x, i, a) => a.indexOf(x) === i);
  const slug = slugify(r.name);
  return {
    slug,
    name: r.name,
    monogram: monogram(r.name),
    hue: r.hue,
    oneLiner: r.one,
    description: [r.about, r.approach],
    categories: r.cats.map((c) => {
      const cat = CATEGORIES.find((x) => x.slug === c);
      if (!cat) throw new Error(`Unknown category ${c} on ${r.name}`);
      return cat;
    }),
    founders: r.founders.map(([name, role]) => ({ name, role })),
    stage: r.stage,
    valuation: r.val,
    raised: r.raised,
    founded: r.founded,
    hq: r.hq,
    website: `https://${slug}.example`,
    rounds: roundsFor(r, investors),
    investors,
  };
}

const STARTUPS: Startup[] = RAW.map(build);

export function getCategories(): Category[] {
  return CATEGORIES;
}
export function getCategory(slug: string): Category | undefined {
  return CATEGORIES.find((c) => c.slug === slug);
}
export function getStartups(): Startup[] {
  return STARTUPS;
}
export function getStartup(slug: string): Startup | undefined {
  return STARTUPS.find((s) => s.slug === slug);
}
export function startupsIn(category: string): Startup[] {
  return STARTUPS.filter((s) => s.categories.some((c) => c.slug === category)).sort((a, c) => c.raised - a.raised);
}

export interface CategorySummary {
  category: Category;
  count: number;
  /** $M */
  raised: number;
  /** Counts by early (pre-seed, seed), growth (A, B), late (C+ and exits). */
  mix: { early: number; growth: number; late: number };
  top: Startup[];
}
export function summarize(category: Category): CategorySummary {
  const list = startupsIn(category.slug);
  const tier = (s: Startup) => STAGES.indexOf(s.stage);
  return {
    category,
    count: list.length,
    raised: list.reduce((a, c) => a + c.raised, 0),
    mix: {
      early: list.filter((s) => tier(s) <= 1).length,
      growth: list.filter((s) => tier(s) >= 2 && tier(s) <= 3).length,
      late: list.filter((s) => tier(s) >= 4).length,
    },
    top: list.slice(0, 5),
  };
}

/** The newest rounds across all startups. */
export function latestRounds(n: number): { startup: Startup; round: FundingRound }[] {
  return STARTUPS.map((s) => ({ startup: s, round: s.rounds[0] }))
    .sort((a, c) => c.round.date.localeCompare(a.round.date) || c.round.amount - a.round.amount)
    .slice(0, n);
}

/** Startups sharing a category, most-funded first. */
export function related(s: Startup, n: number): Startup[] {
  const cats = new Set(s.categories.map((c) => c.slug));
  return STARTUPS.filter((x) => x.slug !== s.slug && x.categories.some((c) => cats.has(c.slug)))
    .sort((a, c) => c.raised - a.raised)
    .slice(0, n);
}
