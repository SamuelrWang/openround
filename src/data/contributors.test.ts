import assert from "node:assert/strict";
import { test } from "node:test";
import { boards, isExcluded, leaderboard, marker, markerAuthor, recentByAuthor, SCORING, scoreContribution, type Contribution } from "./contributors";
import { gitAuthor, parseGitLog, repoSlug } from "./contributors-source";

const NOW = new Date("2026-11-18T12:00:00Z");
const ada = { key: "ada", name: "ada", login: "ada", url: "https://github.com/ada" };
const lin = { key: "lin", name: "lin", login: "lin" };

const pr = (author: Contribution["author"], date: string, files: Contribution["files"]): Contribution => ({ author, date, kind: "pr", files });

const FIXTURE: Contribution[] = [
  // ada: adds two startups and a founder in one PR, last week
  pr(ada, "2026-11-14T10:00:00Z", [
    { path: "data/startups/acme.yaml", status: "added" },
    { path: "data/startups/beta.yaml", status: "added" },
    { path: "data/people/jane-doe.yaml", status: "added" },
    { path: "src/app/page.tsx", status: "modified" },
  ]),
  // lin: three small fixes spread over time
  pr(lin, "2026-11-17T09:00:00Z", [{ path: "data/startups/acme.yaml", status: "modified" }]),
  pr(lin, "2026-11-01T09:00:00Z", [{ path: "data/investors/northgate.yaml", status: "modified" }]),
  pr(lin, "2026-06-01T09:00:00Z", [{ path: "data/startups/gamma.yaml", status: "removed" }]),
  // bot output folders score no file points; bot authors are dropped entirely
  pr({ key: "dependabot[bot]", name: "dependabot[bot]", login: "dependabot[bot]" }, "2026-11-17T09:00:00Z", [{ path: "package.json", status: "modified" }]),
  pr(ada, "2026-03-01T09:00:00Z", [{ path: "data/news/acme.yaml", status: "modified" }, { path: "data/_staging/x.json", status: "added" }]),
];

test("one contribution: base + startups + entities + edits", () => {
  const s = scoreContribution(FIXTURE[0]);
  assert.equal(s.startupsAdded, 2);
  assert.equal(s.filesEdited, 0);
  assert.equal(s.score, SCORING.pr + 2 * SCORING.startupAdded + SCORING.entityAdded);
});

test("bot folders and code files earn only the base", () => {
  assert.equal(scoreContribution(FIXTURE[5]).score, SCORING.pr);
});

test("file points are capped per contribution", () => {
  const files = Array.from({ length: 500 }, (_, i) => ({ path: `data/startups/s${i}.yaml`, status: "modified" as const }));
  assert.equal(scoreContribution(pr(ada, "2026-11-01T00:00:00Z", files)).score, SCORING.pr + SCORING.filesPerContribution * SCORING.fileEdited);
});

test("all-time ranking, bots excluded, ties broken by recency", () => {
  const rows = leaderboard(FIXTURE, "all", NOW);
  assert.deepEqual(rows.map((r) => r.key), ["ada", "lin"]);
  assert.equal(rows[0].score, SCORING.pr + 2 * SCORING.startupAdded + SCORING.entityAdded + SCORING.pr);
  assert.equal(rows[0].contributions, 2);
  assert.equal(rows[0].lastActive, "2026-11-14T10:00:00Z");
  assert.equal(rows[1].score, 3 * (SCORING.pr + SCORING.fileEdited));
});

test("windows: week and month cut by date", () => {
  const b = boards(FIXTURE, NOW);
  assert.deepEqual(b.week.map((r) => [r.key, r.contributions]), [["ada", 1], ["lin", 1]]);
  assert.deepEqual(b.month.map((r) => [r.key, r.contributions]), [["ada", 1], ["lin", 2]]);
});

test("git-log mode drops agent pipeline commits but keeps a human's", () => {
  const raw = [
    "\u001eSamuel\u001fsam@example.com\u001f2026-11-10T00:00:00Z\u001fMerge batch\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n\u001f\n\nA\tdata/startups/acme.yaml\nM\tdata/people/x.yaml",
    "\u001eGrace\u001f123+grace-h@users.noreply.github.com\u001f2026-11-12T00:00:00Z\u001fFix round date\n\u001f\n\nM\tdata/startups/acme.yaml\nR100\tdata/startups/old.yaml\tdata/startups/new.yaml",
  ].join("");
  const commits = parseGitLog(raw);
  assert.equal(commits.length, 2);
  assert.deepEqual(commits[0].files, [{ path: "data/startups/acme.yaml", status: "added" }, { path: "data/people/x.yaml", status: "modified" }]);
  assert.equal(commits[1].files[1].path, "data/startups/new.yaml");
  assert.ok(isExcluded(commits[0]));
  const rows = leaderboard(commits, "all", NOW);
  assert.deepEqual(rows.map((r) => r.login), ["grace-h"]);
  assert.equal(rows[0].score, SCORING.commit + 2 * SCORING.fileEdited);
  assert.equal(rows[0].url, "https://github.com/grace-h");
});

test("a plain git email never becomes the key", () => {
  const a = gitAuthor("Pat", "pat@corp.example");
  assert.ok(!a.key.includes("pat@"));
  assert.equal(a.url, undefined);
});

test("placeholder repo URL means no GitHub source", () => {
  assert.equal(repoSlug("https://github.com/your-org/startup-tracker"), null);
  assert.equal(repoSlug("https://github.com/acme/atlas"), "acme/atlas");
});

test("a processor commit is credited to the issue author, as a PR", () => {
  const raw = "\u001eSamuel Sun\u001fsam@example.com\u001f2026-11-20T00:00:00Z\u001fAcme: Series A\n\nFixes #7\n\nContrib-Issue: #7\nCo-authored-by: ada <42+ada@users.noreply.github.com>\n\u001f\n\nM\tdata/startups/acme.yaml";
  const [c] = parseGitLog(raw);
  assert.equal(c.author.login, "ada");
  assert.equal(c.kind, "pr");
  assert.ok(!isExcluded(c));
  assert.equal(leaderboard([c], "all", NOW)[0].score, SCORING.pr + SCORING.fileEdited);
});

test("PR marker names the credited author; the maintainer's own work is excluded", () => {
  assert.equal(markerAuthor(`Fixes #3\n\n${marker(3, "grace-h")}`), "grace-h");
  assert.equal(markerAuthor("no marker"), null);
  assert.ok(isExcluded(pr({ key: "samuelrwang", name: "SamuelrWang", login: "SamuelrWang" }, "2026-11-17T00:00:00Z", [])));
});

test("recent contributions per author, newest first, bots out", () => {
  const r = recentByAuthor(FIXTURE, 2);
  assert.deepEqual(r.lin.map((x) => x.date), ["2026-11-17T09:00:00Z", "2026-11-01T09:00:00Z"]);
  assert.equal(r["dependabot[bot]"], undefined);
  assert.deepEqual(r.ada[0].files.map((f) => f.path), ["data/startups/acme.yaml", "data/startups/beta.yaml", "data/people/jane-doe.yaml"]);
});
