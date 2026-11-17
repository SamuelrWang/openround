/**
 * The inclusion rules from CONTRIBUTING.md that can be checked from the data. Used by data:check.
 * A startup must be founded 2016 or later, have at least one sourced round, and show one signal:
 *   a  ≥ $5M raised with an institutional investor (any organisation in data/investors/)
 *   b  a top accelerator or incubator, and a round dated in or after the program year
 *   c  coverage by a recognised outlet, as the publisher of one of its sources
 */
import type { InvestorDoc, StartupDoc } from "./files";

export const MIN_FOUNDED = 2016;
export const MIN_RAISED_USD_M = 5;

/** Publishers that count as real press coverage (signal c). Lower-case, matched exactly. */
export const PRESS_OUTLETS = [
  "techcrunch", "the information", "bloomberg", "reuters", "financial times", "ft", "wall street journal", "wsj", "the wall street journal",
  "forbes", "fortune", "axios", "cnbc", "the verge", "wired", "venturebeat", "business insider", "the new york times", "new york times", "nyt",
  "the economist", "sifted", "semafor", "the washington post", "associated press", "ap news", "bbc", "time", "fast company", "the guardian", "nikkei",
];

export type Signal = "a" | "b" | "c";

export function signals(d: StartupDoc, investors: Map<string, InvestorDoc>): Signal[] {
  const out: Signal[] = [];
  const raised = d.total_raised_usd_m ?? d.rounds.reduce((a, r) => a + (r.amount_usd_m ?? 0), 0);
  const institutional = d.rounds.some((r) => [...r.leads, ...r.investors].some((id) => investors.has(id)));
  if (raised >= MIN_RAISED_USD_M && institutional) out.push("a");
  const program = d.programs.find((p) => ["accelerator", "incubator"].includes(investors.get(p.program)?.type ?? ""));
  if (program && d.rounds.some((r) => !program.year || Number(r.date.slice(0, 4)) >= program.year)) out.push("b");
  if (Object.values(d.sources).some((s) => s.publisher && PRESS_OUTLETS.includes(s.publisher.toLowerCase()))) out.push("c");
  return out;
}
