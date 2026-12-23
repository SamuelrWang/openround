/**
 * Where the leaderboard's contributions come from.
 *
 * 1. GitHub API (once REPO_URL in src/config.ts names the real repo): merged PRs into REPO_BRANCH, each
 *    with its changed files. Set GITHUB_TOKEN in production (60 → 5,000 requests/hour): without it PR files
 *    are not read and only the latest 1,000 closed PRs are paged.
 * 2. git log of data/ (before the repo is public, or if the API fails): commits with their files.
 *
 * The board is cached for an hour ("use cache" + cacheLife("hours")), so the API is hit at most hourly,
 * never per visitor. A merged PR's file list never changes, so it is cached for good.
 */
import { execFileSync } from "node:child_process";
import { cacheLife } from "next/cache";
import { CONTRIB_PREVIEW, REPO_BRANCH, REPO_PUBLIC, REPO_URL } from "../config";
import { demoContributions } from "./contributors-demo";
import { boards, EXCLUDE, markerAuthor, recentByAuthor, type Author, type Boards, type Contribution, type FileChange, type RecentItem } from "./contributors";

const MAX_PR_PAGES = 10; // without a token: 1,000 most recently updated closed PRs
const MAX_FILE_PAGES = 3; // 300 files per PR; scoring caps far below that

export type BoardSource = "github" | "git" | "none" | "demo";
export interface Leaderboard {
  source: BoardSource;
  /** ISO time the board was computed. */
  updated: string;
  boards: Boards;
  /** Latest contributions per author key, for profiles. */
  recent: Record<string, RecentItem[]>;
}

const build = (source: BoardSource, contributions: Contribution[], now: Date): Leaderboard => ({ source, updated: now.toISOString(), boards: boards(contributions, now), recent: recentByAuthor(contributions) });

/** owner/repo from REPO_URL, or null while it is the placeholder. */
export function repoSlug(url = REPO_URL): string | null {
  const m = /^https:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(url);
  if (!m || m[1] === "your-org") return null;
  return `${m[1]}/${m[2]}`;
}

/** GITHUB_TOKEN; in dev, the maintainer's `gh` login if that is unset (the repo is private until launch). */
function token(): string | undefined {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (process.env.NODE_ENV !== "development") return undefined;
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || undefined;
  } catch {
    return undefined;
  }
}

async function gh<T>(path: string): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "startup-tracker-leaderboard" };
  const t = token();
  if (t) headers.Authorization = `Bearer ${t}`;
  const res = await fetch(`https://api.github.com${path}`, { headers });
  if (!res.ok) throw new Error(`GitHub ${res.status} on ${path}`);
  return (await res.json()) as T;
}

interface GhUser {
  login: string;
  avatar_url: string;
  html_url: string;
  type: string;
}
interface GhPull {
  number: number;
  html_url: string;
  body: string | null;
  merged_at: string | null;
  user: GhUser | null;
  base: { ref: string };
}

/** Files of one merged PR. Immutable once merged, so cached for good. */
async function prFiles(repo: string, n: number): Promise<FileChange[]> {
  "use cache";
  cacheLife("max");
  const out: FileChange[] = [];
  for (let page = 1; page <= MAX_FILE_PAGES; page++) {
    const files = await gh<{ filename: string; status: string }[]>(`/repos/${repo}/pulls/${n}/files?per_page=100&page=${page}`);
    for (const f of files) out.push({ path: f.filename, status: f.status === "added" ? "added" : f.status === "removed" ? "removed" : f.status === "renamed" ? "renamed" : "modified" });
    if (files.length < 100) break;
  }
  return out;
}

export async function fromGitHub(repo: string): Promise<Contribution[]> {
  // Unauthenticated (60 requests/hour), one files call per merged PR would exhaust the limit: PRs score without files.
  const authed = !!token();
  if (!authed) console.error("[leaderboard] GITHUB_TOKEN is not set: PR files are not read and only the latest 1,000 closed PRs are paged");
  const merged: GhPull[] = [];
  for (let page = 1; authed || page <= MAX_PR_PAGES; page++) {
    const pulls = await gh<GhPull[]>(`/repos/${repo}/pulls?state=closed&base=${REPO_BRANCH}&sort=updated&direction=desc&per_page=100&page=${page}`);
    merged.push(...pulls.filter((p) => p.merged_at && p.user));
    if (pulls.length < 100) break;
  }
  const out: Contribution[] = [];
  // Small batches: polite to the API, and a failure surfaces before we spend the whole budget.
  for (let i = 0; i < merged.length; i += 6) {
    const batch = merged.slice(i, i + 6);
    const files = authed ? await Promise.all(batch.map((p) => prFiles(repo, p.number))) : batch.map(() => []);
    batch.forEach((p, j) => {
      const u = p.user!;
      // A processor PR (scripts/contrib) is the issue author's work: credit them, not the maintainer who opened it.
      // Only the maintainer's PRs carry a trusted marker; anyone else could name any login in a hidden comment.
      const credited = EXCLUDE.logins.includes(u.login.toLowerCase()) ? markerAuthor(p.body) : null;
      const author: Author = credited ? loginAuthor(credited) : { key: u.login.toLowerCase(), name: u.login, login: u.login, avatar: `${u.avatar_url}${u.avatar_url.includes("?") ? "&" : "?"}s=96`, url: u.html_url, bot: u.type === "Bot" };
      out.push({ author, date: new Date(p.merged_at!).toISOString(), kind: "pr", files: files[j], url: p.html_url });
    });
  }
  return out;
}

/** Short stable hash, so a git email never reaches the page. */
function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

const loginAuthor = (login: string): Author => ({ key: login.toLowerCase(), name: login, login, avatar: `https://github.com/${login}.png?size=96`, url: `https://github.com/${login}` });

/** A GitHub noreply address reveals the login; any other email stays private. */
export function gitAuthor(name: string, email: string): Author {
  const m = /^(?:\d+\+)?([a-z0-9-]+)@users\.noreply\.github\.com$/i.exec(email);
  if (m) return loginAuthor(m[1]);
  return { key: `git-${hash(email.toLowerCase())}`, name };
}

const SEP = "\u001e"; // record separator between commits
const FIELD = "\u001f";

/** Parse `git log --name-status` output written with the format in fromGit(). Exported for tests. */
export function parseGitLog(raw: string): Contribution[] {
  const out: Contribution[] = [];
  for (const rec of raw.split(SEP)) {
    if (!rec.trim()) continue;
    const [name, email, date, body, rest = ""] = rec.split(FIELD);
    const coAuthors = [...body.matchAll(/^co-authored-by:.*<([^>]+)>/gim)].map((m) => m[1].toLowerCase());
    const files: FileChange[] = [];
    for (const line of rest.split("\n")) {
      const [st, ...paths] = line.trim().split("\t");
      if (!st || !paths.length) continue;
      const status = st[0] === "A" ? "added" : st[0] === "D" ? "removed" : st[0] === "R" ? "renamed" : "modified";
      files.push({ path: paths[paths.length - 1], status });
    }
    // A processor commit ("Contrib-Issue: #n") is the issue author's PR, named by their noreply co-author line.
    const contributor = /^contrib-issue: #\d+/im.test(body) ? coAuthors.find((e) => e.endsWith("@users.noreply.github.com")) : undefined;
    // %aI keeps the author's offset; UTC makes string order time order.
    const utc = new Date(date).toISOString();
    if (contributor) out.push({ author: gitAuthor("", contributor), date: utc, kind: "pr", files });
    else out.push({ author: gitAuthor(name, email), date: utc, kind: "commit", files, coAuthors });
  }
  return out;
}

export function fromGit(): Contribution[] {
  const raw = execFileSync("git", ["log", "--no-merges", `--format=${SEP}%aN${FIELD}%aE${FIELD}%aI${FIELD}%B${FIELD}`, "--name-status", "--", "data/"], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  return parseGitLog(raw);
}

/** The last board read from GitHub in this process, served if a later read fails. */
let lastGitHub: Leaderboard | null = null;

/** The board for the /contribute page: GitHub when the repo is set (else its last good read), else git log, else empty. Always empty, with no API call, while the repo is private. */
export async function getLeaderboard(): Promise<Leaderboard> {
  "use cache";
  cacheLife("hours");
  const now = new Date();
  if (!REPO_PUBLIC) return build("none", [], now);
  const repo = repoSlug();
  let board: Leaderboard | null = null;
  if (repo) {
    try {
      board = lastGitHub = build("github", await fromGitHub(repo), now);
    } catch (e) {
      console.warn(`[leaderboard] GitHub API failed, using ${lastGitHub ? "the last good board" : "git log"}: ${(e as Error).message}`);
      board = lastGitHub;
    }
  }
  if (!board) {
    try {
      board = build("git", fromGit(), now);
    } catch {
      board = build("none", [], now);
    }
  }
  // Sample contributors while the real board is empty: always in dev, in production while CONTRIB_PREVIEW is on.
  if ((process.env.NODE_ENV === "development" || CONTRIB_PREVIEW) && board.boards.all.length === 0) return build("demo", demoContributions(now), now);
  return board;
}

export interface GitHubUser {
  login: string;
  name: string | null;
  avatar: string;
  url: string;
  bio: string | null;
  location: string | null;
  blog: string | null;
  x: string | null;
  joined: string;
}

/** A contributor's public GitHub profile, cached for a day. Null when GitHub has no such user or is unreachable. */
export async function getGitHubUser(login: string): Promise<GitHubUser | null> {
  "use cache";
  cacheLife("days");
  try {
    const u = await gh<{ login: string; name: string | null; avatar_url: string; html_url: string; bio: string | null; location: string | null; blog: string | null; twitter_username: string | null; created_at: string; type: string }>(`/users/${encodeURIComponent(login)}`);
    if (u.type !== "User") return null;
    const candidate = u.blog ? (/^https?:\/\//.test(u.blog) ? u.blog : `https://${u.blog}`) : null;
    const blog = candidate && URL.canParse(candidate) ? candidate : null;
    return { login: u.login, name: u.name, avatar: `${u.avatar_url}${u.avatar_url.includes("?") ? "&" : "?"}s=192`, url: u.html_url, bio: u.bio, location: u.location, blog, x: u.twitter_username ? `https://x.com/${u.twitter_username}` : null, joined: u.created_at };
  } catch {
    return null;
  }
}

export interface ContributorProfile {
  /** Rank on the all-time board (1-based), board size, and the row. */
  rank: number;
  of: number;
  row: Boards["all"][number];
  recent: RecentItem[];
  source: BoardSource;
}

/** A login's standing on the board, or null if they have no counted contribution. */
export async function getContributor(login: string): Promise<ContributorProfile | null> {
  const board = await getLeaderboard();
  const i = board.boards.all.findIndex((r) => r.login?.toLowerCase() === login.toLowerCase());
  if (i < 0) return null;
  const row = board.boards.all[i];
  return { rank: i + 1, of: board.boards.all.length, row, recent: board.recent[row.key] ?? [], source: board.source };
}
