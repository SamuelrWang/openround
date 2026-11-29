/**
 * npm run data:history
 * Each startup, investor and person file's change history from git, for the "History" card on its page:
 * .data/history.json (gitignored), newest first, the last 8 changes per file plus the total count.
 * Vercel checks out only the last few commits; this deepens the clone first (GITHUB_TOKEN, if set, for a
 * private repo). If that fails, the history is marked partial and pages still render what there is.
 * Runs in prebuild and predev. Never the source of truth: git is.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const HISTORY = join(process.cwd(), ".data", "history.json");
const KEEP = 8;
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "pipe"] });

let partial = false;
try {
  if (git("rev-parse", "--is-shallow-repository").trim() === "true") {
    const repo = process.env.VERCEL_GIT_REPO_OWNER && process.env.VERCEL_GIT_REPO_SLUG ? `github.com/${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}` : null;
    const token = process.env.GITHUB_TOKEN;
    try {
      if (repo) git("fetch", "--quiet", "--unshallow", `https://${token ? `x-access-token:${token}@` : ""}${repo}.git`, "HEAD");
      else git("fetch", "--quiet", "--unshallow");
    } catch {
      partial = true;
    }
  }
} catch {
  partial = true;
}

/** `by`: the issue author credited on a contribution-processor commit (Contrib-Issue trailer + noreply co-author). */
type Change = { sha: string; date: string; author: string; subject: string; by?: string };
const files: Record<string, { total: number; changes: Change[] }> = {};
try {
  const log = git("log", "--no-merges", "--format=%x1e%H%x1f%aI%x1f%an%x1f%s%x1f%(trailers:key=Contrib-Issue,key=Co-authored-by,separator=%x1d)%x1f", "--name-only", "--", "data/startups", "data/investors", "data/people");
  for (const block of log.split("\x1e").slice(1)) {
    const [sha, date, author, subject, trailers, rest = ""] = block.split("\x1f");
    const paths = rest.split("\n");
    const by = /Contrib-Issue:/i.test(trailers) ? /Co-authored-by:[^<]*<(?:\d+\+)?([A-Za-z0-9-]+)@users\.noreply\.github\.com>/i.exec(trailers)?.[1] : undefined;
    for (const p of paths) {
      if (!/^data\/(startups|investors|people)\/[a-z0-9-]+\.yaml$/.test(p)) continue;
      const f = (files[p] ??= { total: 0, changes: [] });
      f.total++;
      if (f.changes.length < KEEP) f.changes.push({ sha, date: date.slice(0, 10), author, subject, ...(by ? { by } : {}) });
    }
  }
} catch {
  partial = true;
}

// Only files that still exist (renamed, folded and archived ones have no page).
for (const p of Object.keys(files)) if (!existsSync(p)) delete files[p];
mkdirSync(dirname(HISTORY), { recursive: true });
writeFileSync(HISTORY, JSON.stringify({ partial, files }));
console.log(`history: ${Object.keys(files).length} files${partial ? " (partial: shallow clone)" : ""} → ${HISTORY}`);
