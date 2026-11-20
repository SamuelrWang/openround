/**
 * A data file's change history, from .data/history.json (npm run data:history, written from git before every
 * build and `next dev`). Missing file or no entry → null, and the page shows no History card.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { REPO_BRANCH, REPO_URL } from "../config";

export type Change = { sha: string; date: string; author: string; subject: string; url: string };
type Raw = { partial: boolean; files: Record<string, { total: number; changes: Omit<Change, "url">[] }> };

const FILE = join(process.cwd(), ".data", "history.json");
let cache: { mtime: number; raw: Raw } | null = null;

function load(): Raw | null {
  if (!existsSync(FILE)) return null;
  const mtime = statSync(FILE).mtimeMs;
  if (cache?.mtime !== mtime) {
    try {
      cache = { mtime, raw: JSON.parse(readFileSync(FILE, "utf8")) as Raw };
    } catch {
      return null;
    }
  }
  return cache.raw;
}

/** `path` is repo-relative, e.g. data/startups/modal.yaml. */
export function historyOf(path: string): { changes: Change[]; total: number; fullUrl: string } | null {
  const f = load()?.files[path];
  if (!f?.changes.length) return null;
  return { changes: f.changes.map((c) => ({ ...c, url: `${REPO_URL}/commit/${c.sha}` })), total: f.total, fullUrl: `${REPO_URL}/commits/${REPO_BRANCH}/${path}` };
}
