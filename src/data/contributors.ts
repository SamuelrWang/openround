/**
 * Contributor leaderboard: config, scoring and aggregation. Pure (no I/O) so it is unit-tested with
 * fixtures; the GitHub API and git-log readers live in contributors-source.ts and produce Contribution[].
 */

/** Points. One place: the page's tooltip prints `SCORE_FORMULA`, built from these numbers. */
export const SCORING = {
  /** Each merged pull request (GitHub API mode). */
  pr: 5,
  /** Each commit touching data/ (git-log fallback, before the repo is public). Low so commit count can't be farmed. */
  commit: 1,
  /** Each new data/startups/<id>.yaml. */
  startupAdded: 10,
  /** Each new person or investor file. */
  entityAdded: 3,
  /** Each existing data file edited (a startup, person or investor fixed). */
  fileEdited: 1,
  /** Files past this count in one PR/commit score nothing: bulk reformatting is not more help. */
  filesPerContribution: 20,
} as const;

export const SCORE_FORMULA = [
  `${SCORING.pr} per merged PR`,
  `${SCORING.startupAdded} per startup added`,
  `${SCORING.entityAdded} per person or investor added`,
  `${SCORING.fileEdited} per file fixed (max ${SCORING.filesPerContribution} per PR)`,
].join(" · ");

/** Who never appears on the board. Lower-case. */
export const EXCLUDE = {
  /**
   * GitHub logins. The maintainer opens every processor PR (scripts/contrib), but those are credited to the
   * issue author through the PR's marker, so excluding the maintainer drops only their own direct work.
   */
  logins: ["samuelrwang"] as string[],
  /** Git author names (git-log mode). */
  names: [] as string[],
  /**
   * git-log mode only: commits co-authored by these addresses are the maintainers' research pipeline
   * (every commit to date is "Co-Authored-By: Claude …"), not community work. PRs are judged by their
   * author, so a contributor who uses an AI assistant still counts.
   */
  agentCoAuthors: ["noreply@anthropic.com"],
};

/** Data paths that count. Bot-written folders and staging do not. */
const COUNTED = /^data\/(startups|people|investors|candidates)\/[^/]+\.yaml$/;
const ENTITY_ADD = /^data\/(people|investors)\//;

/**
 * Hidden marker the contribution processor (scripts/contrib) puts on every PR and comment it writes. On a PR it
 * names the issue author, who gets the credit for the PR (the maintainer only opened it for them).
 */
export const MARKER = "openround-contrib";
export const marker = (issue: number, author: string) => `<!-- ${MARKER} issue=${issue} author=${author} -->`;
export function markerAuthor(body: string | null | undefined): string | null {
  const m = new RegExp(`<!-- ${MARKER} issue=\\d+ author=([A-Za-z0-9-]+) -->`).exec(body ?? "");
  return m ? m[1] : null;
}

export interface Author {
  /** Stable id: GitHub login, or a hash of the git email. Never the email itself. */
  key: string;
  name: string;
  login?: string;
  avatar?: string;
  url?: string;
  bot?: boolean;
}

export interface FileChange {
  path: string;
  status: "added" | "modified" | "removed" | "renamed";
}

export interface Contribution {
  author: Author;
  /** ISO date-time: PR merge time or commit time. */
  date: string;
  kind: "pr" | "commit";
  files: FileChange[];
  /** Co-author emails from the commit message (git-log mode). */
  coAuthors?: string[];
  /** The PR on GitHub (API mode). */
  url?: string;
}

export interface ContributorRow {
  key: string;
  name: string;
  login?: string;
  avatar?: string;
  url?: string;
  score: number;
  /** Merged PRs (API) or commits (git log). */
  contributions: number;
  startupsAdded: number;
  filesEdited: number;
  /** ISO date of the latest counted contribution. */
  lastActive: string;
}

export type Window = "all" | "month" | "week";
export const WINDOW_DAYS: Record<Window, number | null> = { all: null, month: 30, week: 7 };

const BOT_LOGIN = /\[bot\]$|^(dependabot|renovate|github-actions)\b/i;

export function isExcluded(c: Contribution): boolean {
  const a = c.author;
  if (a.bot || BOT_LOGIN.test(a.login ?? "") || BOT_LOGIN.test(a.name)) return true;
  if (a.login && EXCLUDE.logins.includes(a.login.toLowerCase())) return true;
  if (EXCLUDE.names.includes(a.name.toLowerCase())) return true;
  if (c.kind === "commit" && c.coAuthors?.some((e) => EXCLUDE.agentCoAuthors.includes(e.toLowerCase()))) return true;
  return false;
}

/** Points for one PR or commit. */
export function scoreContribution(c: Contribution): { score: number; startupsAdded: number; filesEdited: number } {
  let startupsAdded = 0;
  let entitiesAdded = 0;
  let filesEdited = 0;
  for (const f of c.files.filter((f) => COUNTED.test(f.path)).slice(0, SCORING.filesPerContribution)) {
    if (f.status === "added" && f.path.startsWith("data/startups/")) startupsAdded++;
    else if (f.status === "added" && ENTITY_ADD.test(f.path)) entitiesAdded++;
    else filesEdited++; // edits, renames and removals of wrong entries are all upkeep
  }
  const base = c.kind === "pr" ? SCORING.pr : SCORING.commit;
  return { score: base + startupsAdded * SCORING.startupAdded + entitiesAdded * SCORING.entityAdded + filesEdited * SCORING.fileEdited, startupsAdded, filesEdited };
}

/** Ranked rows for one window. `now` is passed in so the result is deterministic. */
export function leaderboard(contributions: Contribution[], window: Window, now: Date): ContributorRow[] {
  const days = WINDOW_DAYS[window];
  const since = days === null ? -Infinity : now.getTime() - days * 86_400_000;
  const rows = new Map<string, ContributorRow>();
  for (const c of contributions) {
    if (isExcluded(c) || Date.parse(c.date) < since) continue;
    const s = scoreContribution(c);
    const r = rows.get(c.author.key) ?? { key: c.author.key, name: c.author.name, login: c.author.login, avatar: c.author.avatar, url: c.author.url, score: 0, contributions: 0, startupsAdded: 0, filesEdited: 0, lastActive: c.date };
    r.score += s.score;
    r.contributions++;
    r.startupsAdded += s.startupsAdded;
    r.filesEdited += s.filesEdited;
    if (c.date > r.lastActive) r.lastActive = c.date;
    // Keep the richest identity seen (a later PR may carry the avatar a commit lacked).
    r.avatar ??= c.author.avatar;
    r.url ??= c.author.url;
    r.login ??= c.author.login;
    rows.set(c.author.key, r);
  }
  return [...rows.values()].sort((a, b) => b.score - a.score || b.lastActive.localeCompare(a.lastActive) || a.name.localeCompare(b.name));
}

export type Boards = Record<Window, ContributorRow[]>;
export const boards = (contributions: Contribution[], now: Date): Boards => ({
  all: leaderboard(contributions, "all", now),
  month: leaderboard(contributions, "month", now),
  week: leaderboard(contributions, "week", now),
});

export interface RecentItem {
  date: string;
  kind: "pr" | "commit";
  url?: string;
  /** Counted data files only, at most 10. */
  files: FileChange[];
}

/** Each contributor's latest counted contributions, newest first: the "Recent contributions" on /u/<login>. */
export function recentByAuthor(contributions: Contribution[], n = 12): Record<string, RecentItem[]> {
  const out: Record<string, RecentItem[]> = {};
  for (const c of [...contributions].sort((a, b) => b.date.localeCompare(a.date))) {
    if (isExcluded(c)) continue;
    const files = c.files.filter((f) => COUNTED.test(f.path)).slice(0, 10);
    const list = (out[c.author.key] ??= []);
    if (list.length < n) list.push({ date: c.date, kind: c.kind, url: c.url, files });
  }
  return out;
}
