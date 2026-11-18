/**
 * Promotion: a discovered startup that meets the inclusion rules becomes tracked. Used by data:merge (on the
 * entries a run touched) and data:promote (on every discovered entry). Edits the yaml Document in place.
 */
import type { Document, YAMLMap } from "yaml";
import { StartupFile, type InvestorDoc } from "../../src/data/files";
import { hasFunding, MIN_FOUNDED, signals, topPrograms } from "../../src/data/inclusion";
import { insertKey, plain, same } from "./doc";

/**
 * Stage follows from the latest sourced round: Pre-seed / Seed / Series A–C map to themselves, Series D–K and Growth to "Series D+", anything unnamed (Other, Debt, Grant) to "Undisclosed". Never a separate fact.
 */
export function stageFromRounds(rounds: { round: string; date: string }[]) {
  // An IPO is an exit (status: public), not a private stage: stage follows the last private round.
  const latest = rounds.filter((r) => r.round !== "IPO").sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!latest) return undefined;
  if (["Pre-seed", "Seed", "Series A", "Series B", "Series C"].includes(latest.round)) return latest.round as "Pre-seed" | "Seed" | "Series A" | "Series B" | "Series C";
  if (/^Series [D-K]$|^Growth$/.test(latest.round)) return "Series D+" as const;
  return "Undisclosed" as const;
}

/**
 * Re-check a TRACKED entry after new facts land (e.g. enrichment finds a direct founding year of 2015 that
 * replaces a batch-derived 2021). If it now breaks a rule data:check enforces for tracked entries (pre-2016,
 * no sourced round or program, no inclusion signal), it goes back to discovered with the reason in `review`.
 * An exit (acquired, public, dead) does not demote: it stays tracked with status + exit, as data:check expects.
 */
export function recheckTracked(d: Document, investorsById: Map<string, InvestorDoc>): { result: "kept" | "demoted" | "skipped"; unmet: string[] } {
  const root = d.contents as YAMLMap;
  if (plain(root.get("tier")) !== "tracked") return { result: "skipped", unmet: [] };
  const parsed = StartupFile.safeParse(d.toJSON());
  if (!parsed.success) return { result: "skipped", unmet: [] };
  const x = parsed.data;
  const unmet: string[] = [];
  if (x.founded !== undefined && x.founded < MIN_FOUNDED) unmet.push(`pre-${MIN_FOUNDED} (founded ${x.founded})`);
  if (!hasFunding(x)) unmet.push("no sourced round");
  else if (!signals(x, investorsById).length) unmet.push("no inclusion signal");
  if (!unmet.length) return { result: "kept", unmet };
  root.set("tier", "discovered");
  const review = (plain(root.get("review")) as string[] | undefined) ?? [];
  const next = [...review.filter((r) => !r.startsWith("not promoted: ")), ...unmet.map((u) => `not promoted: ${u}`), `demoted from tracked: ${unmet.join("; ")}`];
  if (root.get("review") === undefined) insertKey(d, root, "review", next);
  else root.set("review", next);
  return { result: "demoted", unmet };
}

export function promoteDoc(d: Document, investorsById: Map<string, InvestorDoc>): { result: "promoted" | "held" | "skipped" | "invalid"; unmet: string[]; note?: string } {
  const root = d.contents as YAMLMap;
  if (plain(root.get("tier")) !== "discovered") return { result: "skipped", unmet: [] };
  const parsed = StartupFile.safeParse(d.toJSON());
  if (!parsed.success) return { result: "invalid", unmet: [], note: `file does not validate yet (${parsed.error.issues[0]?.path.join(".")}: ${parsed.error.issues[0]?.message})` };
  const x = parsed.data;
  // Stage from the rounds; a startup backed only by a top accelerator has no priced round: Undisclosed.
  const derivedStage = x.stage ?? stageFromRounds(x.rounds) ?? (topPrograms(x).length ? "Undisclosed" : undefined);
  const unmet: string[] = [];
  if (x.status !== "active") unmet.push(`exited (${x.status})`);
  if (x.founded === undefined) unmet.push("no sourced founding year");
  else if (x.founded < MIN_FOUNDED) unmet.push(`pre-${MIN_FOUNDED} (founded ${x.founded})`);
  if (!hasFunding(x)) unmet.push("no sourced round");
  else if (!signals(x, investorsById).length) unmet.push("no inclusion signal");

  const review = (plain(root.get("review")) as string[] | undefined) ?? [];
  const kept = review.filter((r) => !r.startsWith("not promoted: ") && r !== "needs description");
  // A missing description does not block promotion; it is flagged for enrich instead.
  if (!x.description) kept.push("needs description");
  const next = unmet.length ? [...kept, ...unmet.map((u) => `not promoted: ${u}`)] : kept;
  // Same entries in another order = no change (avoid churn when notes were appended after the rule lines).
  if (!same([...next].sort(), [...review].sort())) {
    if (root.get("review") === undefined) insertKey(d, root, "review", next);
    else root.set("review", next);
  }
  if (unmet.length) return { result: "held", unmet };
  root.set("tier", "tracked");
  if (!x.stage && derivedStage) insertKey(d, root, "stage", derivedStage);
  return { result: "promoted", unmet };
}
