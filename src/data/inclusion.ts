/**
 * The inclusion rules from CONTRIBUTING.md that can be checked from the data. Used by data:check.
 * A startup must be founded 2016 or later, have at least one sourced round, and show one signal:
 *   a  ≥ $5M raised with an institutional investor (any organisation in data/investors/)
 *   b  a top accelerator (TOP_ACCELERATORS). Samuel ruling 2026-11-18: the program alone qualifies; it
 *      counts as the sourced round too (no later round needed), with the program page as the source.
 *   c  coverage by a recognised outlet, as the publisher of one of its sources
 * Founding year: a sourced `founded`, or (Samuel ruling 2026-11-18) the top-accelerator batch year,
 * recorded as `founded_basis: accelerator_batch` and never overriding a directly sourced year. Failing both,
 * (Samuel ruling 2026-11-30) the year of incorporation (`founded_basis: incorporation`), else the year of the
 * earliest dated public mention (`founded_basis: first_mention`).
 */
import type { InvestorDoc, StartupDoc } from "./files";

export const MIN_FOUNDED = 2016;
export const MIN_RAISED_USD_M = 5;

/** Publishers that count as real press coverage (signal c). Lower-case, matched exactly after pressOutlet(). */
export const PRESS_OUTLETS = [
  "techcrunch", "the information", "bloomberg", "reuters", "financial times", "ft", "wall street journal", "wsj", "the wall street journal",
  "forbes", "fortune", "axios", "cnbc", "the verge", "wired", "venturebeat", "business insider", "the new york times", "new york times", "nyt",
  "the economist", "sifted", "semafor", "the washington post", "associated press", "ap news", "bbc", "time", "fast company", "the guardian", "nikkei",
];

/** Investor ids of the top accelerators whose backing alone qualifies a startup. */
export const TOP_ACCELERATORS = ["y-combinator", "techstars", "a16z-speedrun", "south-park-commons", "entrepreneur-first", "hf0", "antler", "neo"] as const;
export const isTopAccelerator = (id: string) => (TOP_ACCELERATORS as readonly string[]).includes(id);
/** The startup's top-accelerator programs. */
export const topPrograms = (d: Pick<StartupDoc, "programs">) => d.programs.filter((p) => isTopAccelerator(p.program));
/** A sourced round, or top-accelerator backing (which counts as one). */
export const hasFunding = (d: Pick<StartupDoc, "rounds" | "programs">) => d.rounds.length > 0 || topPrograms(d).length > 0;

/** Total raised in US$ millions: the stated total, else the sum of sourced round amounts. */
export const totalRaisedUsdM = (stated: number | null | undefined, amounts: (number | null | undefined)[]) => stated ?? amounts.reduce<number>((a, n) => a + (n ?? 0), 0);

/** A publisher as an outlet name: "TechCrunch (via Google News)" → "techcrunch". */
const pressOutlet = (publisher: string) => publisher.toLowerCase().replace(/\s*\(.*\)\s*$/, "").trim();

export type Signal = "a" | "b" | "c";

export function signals(d: StartupDoc, investors: Map<string, InvestorDoc>): Signal[] {
  const out: Signal[] = [];
  const raised = totalRaisedUsdM(d.total_raised_usd_m, d.rounds.map((r) => r.amount_usd_m));
  const institutional = d.rounds.some((r) => [...r.leads, ...r.investors].some((id) => investors.has(id)));
  if (raised >= MIN_RAISED_USD_M && institutional) out.push("a");
  if (topPrograms(d).length) out.push("b");
  if (Object.values(d.sources).some((s) => s.publisher && PRESS_OUTLETS.includes(pressOutlet(s.publisher)))) out.push("c");
  return out;
}
