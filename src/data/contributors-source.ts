/**
 * Where the leaderboard's contributions come from.
 *
 * 1. GitHub API (once REPO_URL in src/config.ts names the real repo): merged PRs into REPO_BRANCH, each
 *    with its changed files. Optional GITHUB_TOKEN env var lifts the rate limit (60 → 5,000 requests/hour).
 * 2. git log of data/ (before the repo is public, or if the API fails): commits with their files.
 *
 * The board is cached for an hour ("use cache" + cacheLife("hours")), so the API is hit at most hourly,
 * never per visitor. A merged PR's file list never changes, so it is cached for good.
 */
import { execFileSync } from "node:child_process";
import { cacheLife } from "next/cache";
import { REPO_BRANCH, REPO_URL } from "../config";
import { demoContributions } from "./contributors-demo";
import { boards, type Author, type Boards, type Contribution, type FileChange } from "./contributors";

const MAX_PR_PAGES = 10; // 1,000 most recently updated closed PRs
const MAX_FILE_PAGES = 3; // 300 files per PR; scoring caps far below that

export type BoardSource = "github" | "git" | "none" | "demo";
export interface Leaderboard {
  source: BoardSource;
  /** ISO time the board was computed. */
  updated: string;
  boards: Boards;
}

/** owner/repo from REPO_URL, or null while it is the placeholder. */
export function repoSlug(url = REPO_URL): string | null {
  const m = /^https:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(url);
  if (!m || m[1] === "your-org") return null;
  return `${m[1]}/${m[2]}`;
}

async function gh<T>(path: string): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "startup-tracker-leaderboard" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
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
  const merged: GhPull[] = [];
  for (let page = 1; page <= MAX_PR_PAGES; page++) {
    const pulls = await gh<GhPull[]>(`/repos/${repo}/pulls?state=closed&base=${REPO_BRANCH}&sort=updated&direction=desc&per_page=100&page=${page}`);
    merged.push(...pulls.filter((p) => p.merged_at && p.user));
    if (pulls.length < 100) break;
  }
  const out: Contribution[] = [];
  // Small batches: polite to the API, and a failure surfaces before we spend the whole budget.
  for (let i = 0; i < merged.length; i += 6) {
    const batch = merged.slice(i, i + 6);
    const files = await Promise.all(batch.map((p) => prFiles(repo, p.number)));
    batch.forEach((p, j) => {
      const u = p.user!;
      const author: Author = { key: u.login.toLowerCase(), name: u.login, login: u.login, avatar: `${u.avatar_url}${u.avatar_url.includes("?") ? "&" : "?"}s=96`, url: u.html_url, bot: u.type === "Bot" };
      out.push({ author, date: p.merged_at!, kind: "pr", files: files[j] });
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

/** A GitHub noreply address reveals the login; any other email stays private. */
export function gitAuthor(name: string, email: string): Author {
  const m = /^(?:\d+\+)?([a-z0-9-]+)@users\.noreply\.github\.com$/i.exec(email);
  if (m) {
    const login = m[1];
    return { key: login.toLowerCase(), name: login, login, avatar: `https://github.com/${login}.png?size=96`, url: `https://github.com/${login}` };
  }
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
    out.push({ author: gitAuthor(name, email), date, kind: "commit", files, coAuthors });
  }
  return out;
}

export function fromGit(): Contribution[] {
  const raw = execFileSync("git", ["log", "--no-merges", `--format=${SEP}%aN${FIELD}%aE${FIELD}%aI${FIELD}%B${FIELD}`, "--name-status", "--", "data/"], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  return parseGitLog(raw);
}

/** The board for the /contribute page: GitHub when the repo is set, else git log, else empty. */
export async function getLeaderboard(): Promise<Leaderboard> {
  "use cache";
  cacheLife("hours");
  const now = new Date();
  const repo = repoSlug();
  if (repo) {
    try {
      return { source: "github", updated: now.toISOString(), boards: boards(await fromGitHub(repo), now) };
    } catch (e) {
      console.warn(`[leaderboard] GitHub API failed, using git log: ${(e as Error).message}`);
    }
  }
  let board: Leaderboard;
  try {
    board = { source: "git", updated: now.toISOString(), boards: boards(fromGit(), now) };
  } catch {
    board = { source: "none", updated: now.toISOString(), boards: { all: [], month: [], week: [] } };
  }
  // Dev preview only: fictional contributors while the real board is empty. Never in a build.
  if (process.env.NODE_ENV === "development" && board.boards.all.length === 0) return { source: "demo", updated: now.toISOString(), boards: boards(demoContributions(now), now) };
  return board;
}
