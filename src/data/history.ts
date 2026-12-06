/**
 * A data file's change history, from .data/history.json (npm run data:history, written from git before every
 * build and `next dev`). Missing file or no entry → null, and the page shows no History card.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { CONTRIB_PREVIEW, REPO_BRANCH, REPO_URL } from "../config";
import { DEMO_HISTORY } from "./contributors-demo";

/**
 * `by`: the contributor credited for the change (a processor commit's issue author, from its Contrib-Issue
 * trailer); their row reads "@login" and opens their profile instead of the commit.
 */
export type Change = { sha: string; date: string; author: string; subject: string; url: string; by?: string; avatar?: string };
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

let newest: { raw: Raw; date: string } | null = null;

/** The newest change to any data file (YYYY-MM-DD; changes are stored newest first), or "" without history. */
export function lastDataChange(): string {
  const raw = load();
  if (!raw) return "";
  if (newest?.raw !== raw) newest = { raw, date: Object.values(raw.files).reduce((a, f) => ((f.changes[0]?.date ?? "") > a ? f.changes[0].date : a), "") };
  return newest.date;
}

/** `path` is repo-relative, e.g. data/startups/modal.yaml. */
export function historyOf(path: string): { changes: Change[]; total: number; fullUrl: string } | null {
  const f = load()?.files[path];
  const changes: Change[] = (f?.changes ?? []).map((c) => (c.by ? { ...c, author: `@${c.by}`, url: `/u/${c.by}`, avatar: `https://github.com/${c.by}.png?size=64` } : { ...c, url: `${REPO_URL}/commit/${c.sha}` }));
  let total = f?.total ?? 0;
  // Contributor preview: one sample credited row (config CONTRIB_PREVIEW), labelled as a sample in its subject.
  // No avatar: the sample handle may be a real stranger's GitHub account, so it gets a monogram.
  if (CONTRIB_PREVIEW && path === DEMO_HISTORY.file) {
    changes.unshift({ sha: "sample", date: DEMO_HISTORY.date, author: `@${DEMO_HISTORY.login}`, subject: DEMO_HISTORY.subject, url: `/u/${DEMO_HISTORY.login}`, by: DEMO_HISTORY.login });
    total++;
  }
  if (!changes.length) return null;
  return { changes, total, fullUrl: `${REPO_URL}/commits/${REPO_BRANCH}/${path}` };
}
