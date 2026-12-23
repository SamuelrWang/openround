import { ROUND_TYPES, STARTUP_STAGES } from "./schema";
import type { Stage, Startup } from "./types";

const EXIT_LABEL = { acquired: "Acquired", public: "Public", "shut-down": "Shut down" } as const;

/** How a startup exited, from its status; null while it is active. */
export const exitLabel = (s: Pick<Startup, "status">) => (s.status === "active" ? null : EXIT_LABEL[s.status]);

/** Rounds that say nothing about the stage: skipped when reading it off the rounds. */
const NOT_EQUITY = new Set(["Debt", "Grant"]);
const rank = (round: string) => (ROUND_TYPES as readonly string[]).indexOf(round);

/**
 * The newest equity round's name, read off `rounds` (newest first): "Series F", "Growth", or null when it has no
 * label (Other, IPO) or there is none, because an older series would be out of date. Two rounds on the same date:
 * the later series.
 */
export function latestRound(rounds: { round: string; date: string }[]): string | null {
  const equity = rounds.filter((r) => !NOT_EQUITY.has(r.round));
  const newest = equity.filter((r) => r.date === equity[0].date && rank(r.round) <= rank("Growth"));
  return newest.sort((a, b) => rank(b.round) - rank(a.round))[0]?.round ?? null;
}

/** The stage a startup shows in lists: the recorded one, else its latest round's (Series D and later: "Series D+"). */
export function stageOf(stage: Stage | undefined, rounds: { round: string; date: string }[]): Stage {
  if (stage && stage !== "Undisclosed") return stage;
  const last = latestRound(rounds);
  if (last && /^Series [D-K]$/.test(last)) return "Series D+";
  return ACTIVE_STAGES.find((s) => s === last) ?? "Undisclosed";
}

/** Stages an active startup can be at: every stage except the exit ones. */
export const ACTIVE_STAGES = STARTUP_STAGES.filter((s) => s !== "Public" && s !== "Acquired");
