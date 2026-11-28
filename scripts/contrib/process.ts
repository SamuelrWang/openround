/**
 * npm run contrib:process -- <step> [options]
 *
 * Turns contribution issues (the GitHub issue forms behind every "Suggest an edit" button) into pull requests,
 * on the maintainer's machine. No GitHub Action and no API key: the verifying is done by Sonnet agents inside
 * Claude Code (the /contrib command, .claude/commands/contrib.md), and this script does everything else.
 *
 *   prepare   List open issues with `gh`, skip the ones already handled, and for each one left write
 *             .contrib/issues/<n>/issue.json and a git worktree on branch contrib/issue-<n> (from origin/main)
 *             for the agent to edit (worktrees live in ~/.openround-contrib/). Prints the worklist as JSON.
 *   check <n> data:check inside that issue's worktree (the agent runs this on its own edit).
 *   finish    For every issue with a verdict.json: refuse edits outside data/{startups,investors,people}, run
 *             data:check, commit "Fixes #n" with the issue author as co-author, push and open the PR, and
 *             comment on the issue. A "reject" verdict only comments, saying why.
 *   status    What is prepared, verified and finished.
 *   clean <n> Remove an issue's worktree and workspace.
 *
 * Options:
 *   --dry-run      Touch nothing on GitHub: write the diff, PR body and comment to .contrib/issues/<n>/out/.
 *   --issue 12,14  Only these issues.
 *   --fixture f    Read issues from a JSON file instead of GitHub (tests; same shape as `gh issue list --json`).
 *   --fresh        Prepare again even if a verdict already exists locally.
 *
 * Idempotent: GitHub is the record (an open/merged PR with "Fixes #n", or a processor comment the author has
 * not answered), backed by .contrib/ledger.json. Running it twice opens nothing twice.
 */
import { execFileSync, type ExecFileSyncOptions } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { REPO_URL } from "../../src/config";
import { ALLOWED, checkVerdict, coAuthor, handled, issueComment, issueKind, parseForm, prBody, targetFile, urls, type GhComment, type Verdict } from "./lib";

const args = process.argv.slice(2);
const step = args[0] ?? "status";
const flag = (f: string) => args.includes(f);
const opt = (f: string) => {
  const i = args.indexOf(f);
  return i >= 0 ? args[i + 1] : undefined;
};
const DRY = flag("--dry-run");
const only = new Set((opt("--issue") ?? args.filter((a, i) => i > 0 && /^\d+$/.test(a) && !args[i - 1]?.startsWith("--")).join(",")).split(",").filter(Boolean).map(Number));

const run = (cmd: string, a: string[], o: ExecFileSyncOptions = {}) => (execFileSync(cmd, a, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"], ...o }) as string).trim();
const ROOT = run("git", ["rev-parse", "--show-toplevel"]);
const WORK = join(ROOT, ".contrib");
const REPO = /github\.com\/([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(REPO_URL)?.[1] ?? "";
const dir = (n: number) => join(WORK, "issues", String(n));
/** Worktrees live outside the repo, so tsc, eslint and the dev server never see their copy of data/. */
const WT = process.env.CONTRIB_WORKTREES ?? join(homedir(), ".openround-contrib");
const wt = (n: number) => join(WT, `issue-${n}`);
const branch = (n: number) => `contrib/issue-${n}`;
const gh = (a: string[]) => run("gh", a);
const readJson = <T>(f: string, fallback: T): T => (existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as T) : fallback);
const today = () => new Date().toISOString().slice(0, 10);

interface Ledger {
  [n: string]: { status: "prepared" | "dry-run" | "committed" | "pushed" | "pr" | "commented" | "check-failed" | "refused"; at: string; pr?: string; note?: string };
}
const LEDGER = join(WORK, "ledger.json");
const ledger = () => readJson<Ledger>(LEDGER, {});
function record(n: number, entry: Omit<Ledger[string], "at">) {
  const l = ledger();
  l[n] = { ...entry, at: new Date().toISOString() };
  mkdirSync(WORK, { recursive: true });
  writeFileSync(LEDGER, JSON.stringify(l, null, 2));
}

interface RawIssue {
  number: number;
  title: string;
  body: string;
  url: string;
  createdAt: string;
  author: { login: string; id?: number };
  labels: { name: string }[];
  comments?: GhComment[];
}

function listIssues(): RawIssue[] {
  const fixture = opt("--fixture");
  if (fixture) return JSON.parse(readFileSync(fixture, "utf8")) as RawIssue[];
  return JSON.parse(gh(["issue", "list", "-R", REPO, "--state", "open", "--limit", "200", "--json", "number,title,body,url,createdAt,author,labels"])) as RawIssue[];
}

function commentsOf(i: RawIssue): GhComment[] {
  if (i.comments || opt("--fixture")) return i.comments ?? [];
  return (JSON.parse(gh(["issue", "view", String(i.number), "-R", REPO, "--json", "comments"])) as { comments: GhComment[] }).comments;
}

function prsFixing(n: number): { state: string; body: string }[] {
  if (opt("--fixture")) return [];
  return JSON.parse(gh(["pr", "list", "-R", REPO, "--state", "all", "--search", `"#${n}" in:body`, "--json", "state,body"])) as { state: string; body: string }[];
}

function userId(login: string, given?: number): number | null {
  if (given) return given;
  try {
    return Number(gh(["api", `users/${login}`, "--jq", ".id"])) || null;
  } catch {
    return null;
  }
}

/** origin/main, fetched (read-only). Falls back to local main when offline. */
function baseRef(): string {
  try {
    run("git", ["fetch", "--quiet", "origin", "main"], { cwd: ROOT });
    return "origin/main";
  } catch {
    console.warn("[contrib] git fetch failed; basing on local main");
    return "main";
  }
}

function makeWorktree(n: number, base: string) {
  const path = wt(n);
  if (!existsSync(path)) {
    mkdirSync(WT, { recursive: true });
    run("git", ["worktree", "add", "--quiet", "-B", branch(n), path, base], { cwd: ROOT });
  }
  // The checker and tsx resolve packages from the worktree's cwd too.
  if (!existsSync(join(path, "node_modules"))) symlinkSync(join(ROOT, "node_modules"), join(path, "node_modules"));
  return path;
}

function prepare() {
  if (!REPO && !opt("--fixture")) throw new Error("REPO_URL in src/config.ts does not name a GitHub repo");
  const base = baseRef();
  const ready: object[] = [];
  const skipped: { issue: number; why: string }[] = [];
  for (const i of listIssues()) {
    if (only.size && !only.has(i.number)) continue;
    const kind = issueKind(i.labels.map((l) => l.name));
    if (kind === "removal") {
      skipped.push({ issue: i.number, why: "removal request: a maintainer handles these by hand (privacy)" });
      continue;
    }
    if (kind === "other") {
      skipped.push({ issue: i.number, why: "not from a contribution form" });
      continue;
    }
    const h = handled({ number: i.number, author: i.author.login, comments: commentsOf(i) }, prsFixing(i.number));
    if (h.handled) {
      skipped.push({ issue: i.number, why: h.why });
      continue;
    }
    if (existsSync(join(dir(i.number), "verdict.json")) && !flag("--fresh")) {
      skipped.push({ issue: i.number, why: "verified already: run finish (or prepare --fresh)" });
      continue;
    }
    const fields = parseForm(i.body);
    const target = targetFile(fields.page ?? "");
    const path = makeWorktree(i.number, base);
    const issue = {
      number: i.number,
      url: i.url,
      title: i.title,
      kind,
      author: { login: i.author.login, id: userId(i.author.login, i.author.id) },
      created: i.createdAt,
      fields,
      cited: urls(i.body),
      target: target ? { file: target, exists: existsSync(join(path, target)) } : null,
      worktree: path,
      base,
      prepared: today(),
    };
    mkdirSync(dir(i.number), { recursive: true });
    rmSync(join(dir(i.number), "verdict.json"), { force: true });
    writeFileSync(join(dir(i.number), "issue.json"), JSON.stringify(issue, null, 2));
    record(i.number, { status: "prepared" });
    ready.push({ issue: i.number, kind, title: i.title, dir: dir(i.number), worktree: path, target: issue.target?.file ?? null, cited: issue.cited.length });
  }
  console.log(JSON.stringify({ ready, skipped }, null, 2));
}

/** data:check inside the worktree. Returns the failure text, or null when it passes. */
function check(n: number): string | null {
  try {
    run("npx", ["tsx", join(ROOT, "scripts", "check.ts")], { cwd: wt(n) });
    return null;
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string };
    return `${err.stdout ?? ""}\n${err.stderr ?? ""}`.split("\n").filter((l) => /error|✖|fail/i.test(l)).slice(0, 40).join("\n") || "data:check failed";
  }
}

const gitLines = (n: number, a: string[]) => run("git", a, { cwd: wt(n) }).split("\n").filter(Boolean);
/** Edits not committed yet (tracked and untracked). */
const uncommitted = (n: number) => [...new Set([...gitLines(n, ["diff", "--name-only", "HEAD"]), ...gitLines(n, ["ls-files", "--others", "--exclude-standard"])])].filter((f) => f !== "node_modules");
/** Every file the issue's branch changes against its base: committed by an earlier finish, plus uncommitted. */
const changedFiles = (n: number, base: string) => [...new Set([...gitLines(n, ["diff", "--name-only", `${base}...HEAD`]), ...uncommitted(n)])];
const committed = (n: number, base: string) => Number(run("git", ["rev-list", "--count", `${base}..HEAD`], { cwd: wt(n) })) > 0;
const openPr = (n: number) => gh(["pr", "list", "-R", REPO, "--head", branch(n), "--state", "open", "--json", "url", "--jq", ".[0].url // empty"]) || null;

function finishOne(n: number) {
  const issue = readJson<{ number: number; author: { login: string; id: number | null }; url: string; base?: string } | null>(join(dir(n), "issue.json"), null);
  const raw = readJson<unknown>(join(dir(n), "verdict.json"), null);
  if (!issue || !raw) return console.log(`#${n}: not verified yet`);
  const problems = checkVerdict(raw);
  if (problems.length) return console.log(`#${n}: bad verdict.json: ${problems.join("; ")}`);
  const v = raw as Verdict;
  const who = { number: n, author: issue.author.login };
  const out = join(dir(n), "out");
  mkdirSync(out, { recursive: true });

  if (v.decision === "reject") {
    const body = issueComment(who, v);
    writeFileSync(join(out, "comment.md"), body);
    if (DRY) {
      record(n, { status: "dry-run", note: "reject: comment written to out/comment.md" });
      return console.log(`#${n}: reject (dry run) → ${join(out, "comment.md")}`);
    }
    gh(["issue", "comment", String(n), "-R", REPO, "--body-file", join(out, "comment.md")]);
    try {
      gh(["issue", "edit", String(n), "-R", REPO, "--add-label", "needs-source"]);
    } catch {
      /* label may not exist yet */
    }
    record(n, { status: "commented" });
    return console.log(`#${n}: commented (no PR)`);
  }

  const base = issue.base ?? "origin/main";
  const files = changedFiles(n, base);
  const outside = files.filter((f) => !ALLOWED.test(f));
  if (!files.length) return console.log(`#${n}: verdict says PR but the worktree has no changes`);
  if (outside.length) {
    record(n, { status: "refused", note: `edits outside data files: ${outside.join(", ")}` });
    return console.log(`#${n}: REFUSED, edits outside data/{startups,investors,people}: ${outside.join(", ")}`);
  }
  const failed = check(n);
  if (failed) {
    record(n, { status: "check-failed", note: failed.slice(0, 500) });
    writeFileSync(join(out, "check.txt"), failed);
    return console.log(`#${n}: data:check failed → ${join(out, "check.txt")}`);
  }

  const cwd = wt(n);
  const pending = uncommitted(n);
  const ahead = committed(n, base);
  if (pending.length) {
    run("git", ["add", "--", ...pending], { cwd });
    const message = [v.title, "", `Fixes #${n}`, "", `Contrib-Issue: #${n}`, coAuthor(issue.author.login, issue.author.id)].join("\n");
    run("git", ahead ? ["commit", "--quiet", "--amend", "--no-edit"] : ["commit", "--quiet", "-m", message], { cwd });
  }
  const body = prBody(who, v);
  writeFileSync(join(out, "pr.md"), body);
  writeFileSync(join(out, "diff.patch"), run("git", ["show", "--format=%B", "HEAD"], { cwd }));

  if (DRY) {
    writeFileSync(join(out, "comment.md"), issueComment(who, v, "(PR link)"));
    writeFileSync(join(out, "would-run.txt"), [`git push -u origin ${branch(n)}`, `gh pr create -R ${REPO} --base main --head ${branch(n)} --title ${JSON.stringify(v.title)} --body-file out/pr.md`, `gh issue comment ${n} -R ${REPO} --body-file out/comment.md`].join("\n"));
    // Undo the local commit so a later live finish starts from the same edit.
    if (pending.length && !ahead) {
      run("git", ["reset", "--quiet", "--soft", "HEAD~1"], { cwd });
      run("git", ["reset", "--quiet"], { cwd });
    }
    record(n, { status: "dry-run", note: "PR body, diff and comment in out/" });
    return console.log(`#${n}: PR (dry run) → ${out}`);
  }

  // Each step is recorded, so a finish that failed part way (push, PR or comment) resumes on the next run.
  const prev = ledger()[n]?.pr;
  record(n, { status: "committed", pr: prev });
  run("git", ["push", "--quiet", "-u", "origin", branch(n)], { cwd });
  const url = prev ?? openPr(n) ?? gh(["pr", "create", "-R", REPO, "--base", "main", "--head", branch(n), "--title", v.title, "--body-file", join(out, "pr.md")]);
  record(n, { status: "pushed", pr: url });
  writeFileSync(join(out, "comment.md"), issueComment(who, v, url));
  gh(["issue", "comment", String(n), "-R", REPO, "--body-file", join(out, "comment.md")]);
  record(n, { status: "pr", pr: url });
  run("git", ["worktree", "remove", "--force", cwd], { cwd: ROOT });
  console.log(`#${n}: ${url}`);
}

function finish() {
  const numbers = only.size ? [...only] : Object.entries(ledger()).filter(([, e]) => e.status !== "pr" && e.status !== "commented").map(([n]) => Number(n));
  for (const n of numbers.sort((a, b) => a - b)) {
    if (existsSync(join(dir(n), "verdict.json"))) finishOne(n);
    else console.log(`#${n}: no verdict.json yet`);
  }
}

function status() {
  const l = ledger();
  const rows = Object.entries(l).map(([n, e]) => `#${n.padEnd(5)} ${e.status.padEnd(13)} ${e.at.slice(0, 16)} ${e.pr ?? e.note ?? ""}${existsSync(join(dir(Number(n)), "verdict.json")) ? "" : " (no verdict)"}`);
  console.log(rows.length ? rows.join("\n") : "Nothing prepared. Run: npm run contrib:process -- prepare --dry-run");
}

function clean(n: number) {
  if (existsSync(wt(n))) run("git", ["worktree", "remove", "--force", wt(n)], { cwd: ROOT });
  try {
    run("git", ["branch", "-D", branch(n)], { cwd: ROOT });
  } catch {
    /* no branch */
  }
  rmSync(dir(n), { recursive: true, force: true });
  const l = ledger();
  delete l[n];
  writeFileSync(LEDGER, JSON.stringify(l, null, 2));
  console.log(`#${n}: cleaned`);
}

if (step === "prepare") prepare();
else if (step === "check") for (const n of only) console.log(`#${n}: ${check(n) ?? "data:check passed"}`);
else if (step === "finish") finish();
else if (step === "status") status();
else if (step === "clean") for (const n of only) clean(n);
else {
  console.error(`Unknown step "${step}". Steps: prepare, check <n>, finish, status, clean <n>. Add --dry-run to touch nothing on GitHub.`);
  process.exit(1);
}
