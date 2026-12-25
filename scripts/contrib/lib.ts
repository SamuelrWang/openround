/**
 * Pure helpers for the issue → PR processor (scripts/contrib/process.ts). No I/O here, so they are unit-tested.
 */

import { MARKER, marker } from "../../src/data/contributors";

export { MARKER, marker, markerAuthor } from "../../src/data/contributors";

export type IssueKind = "edit-startup" | "edit-investor" | "edit-person" | "correction" | "new-startup" | "removal" | "other";

/** Which form an issue came from, by its labels (set by .github/ISSUE_TEMPLATE/*.yml). */
export function issueKind(labels: string[]): IssueKind {
  const l = new Set(labels.map((x) => x.toLowerCase()));
  if (l.has("removal") || l.has("privacy")) return "removal";
  if (l.has("new startup")) return "new-startup";
  if (l.has("correction")) return "correction";
  if (l.has("edit") && l.has("investor")) return "edit-investor";
  if (l.has("edit") && l.has("person")) return "edit-person";
  if (l.has("edit")) return "edit-startup";
  return "other";
}

/** "Some Label" → "some_label", matching the form field ids loosely. */
const key = (label: string) => label.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/**
 * An issue-form body ("### Label\n\nvalue\n\n### Label…") as { key: value }. "_No response_" becomes "".
 * Keys are the labels slugged ("What is wrong, and what is right" → "what_is_wrong_and_what_is_right").
 */
export function parseForm(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  const parts = body.replace(/\r\n/g, "\n").split(/^### +/m).slice(1);
  for (const part of parts) {
    const nl = part.indexOf("\n");
    const label = (nl < 0 ? part : part.slice(0, nl)).trim();
    const value = (nl < 0 ? "" : part.slice(nl + 1)).trim();
    out[key(label)] = value === "_No response_" ? "" : value;
  }
  return out;
}

/** Every http(s) URL in a text, de-duplicated, in order. */
export function urls(text: string): string[] {
  return [...new Set([...text.matchAll(/https?:\/\/[^\s<>()"'`\]]+/g)].map((m) => m[0].replace(/[.,;:!?]+$/, "")))];
}

/** The data file a site path points at ("/s/supabase" → data/startups/supabase.yaml), or null. */
export function targetFile(page: string): string | null {
  const m = /(?:^|\/)(s|investors|people)\/([a-z0-9][a-z0-9-]*)\/?(?:[?#].*)?$/i.exec(page.trim());
  if (!m) return null;
  const dir = { s: "startups", investors: "investors", people: "people" }[m[1].toLowerCase() as "s" | "investors" | "people"];
  return `data/${dir}/${m[2].toLowerCase()}.yaml`;
}

export interface GhComment {
  author: { login: string } | null;
  body: string;
  createdAt: string;
}

export type Handled = { handled: false } | { handled: true; why: string };

/**
 * Whether an issue is already dealt with, from what GitHub shows (so a second run, or a run on another machine,
 * skips it): an open or merged PR that fixes it, or a processor comment the author has not answered since.
 */
export function handled(issue: { number: number; author: string; comments: GhComment[] }, prs: { state: string; body: string }[]): Handled {
  const fixes = new RegExp(`\\b(fixes|closes|resolves) #${issue.number}\\b`, "i");
  const pr = prs.find((p) => fixes.test(p.body) && (p.state === "OPEN" || p.state === "MERGED"));
  if (pr) return { handled: true, why: `PR ${pr.state.toLowerCase()}` };
  const ours = issue.comments.filter((c) => c.body.includes(`<!-- ${MARKER} `));
  if (!ours.length) return { handled: false };
  const last = ours[ours.length - 1].createdAt;
  const answered = issue.comments.some((c) => c.author?.login.toLowerCase() === issue.author.toLowerCase() && c.createdAt > last);
  return answered ? { handled: false } : { handled: true, why: "waiting on the author" };
}

/** Only these files may change in a processor PR. Anything else means the agent overstepped: refuse. */
export const ALLOWED = /^data\/(startups|investors|people)\/[a-z0-9][a-z0-9-]*\.yaml$/;

export interface Verdict {
  /** "pr": at least one change confirmed and written; "reject": nothing confirmed, comment only. */
  decision: "pr" | "reject";
  /** PR title, ≤ 70 chars, e.g. "Supabase: Series E (2025-10-03)". */
  title: string;
  confirmed: { field: string; value: string; url: string; quote: string }[];
  rejected: { field: string; value: string; reason: string }[];
  /** Plain words to the issue author: what was not taken and what source would fix it. */
  comment: string;
}

export function checkVerdict(v: unknown): string[] {
  const e: string[] = [];
  const o = v as Partial<Verdict> | null;
  if (!o || typeof o !== "object") return ["verdict.json is not an object"];
  if (o.decision !== "pr" && o.decision !== "reject") e.push('decision must be "pr" or "reject"');
  if (typeof o.title !== "string" || !o.title.trim()) e.push("title missing");
  if (!Array.isArray(o.confirmed)) e.push("confirmed must be an array");
  if (!Array.isArray(o.rejected)) e.push("rejected must be an array");
  if (typeof o.comment !== "string") e.push("comment must be a string");
  if (o.decision === "pr" && Array.isArray(o.confirmed) && !o.confirmed.length) e.push("a PR needs at least one confirmed fact");
  for (const c of Array.isArray(o.confirmed) ? o.confirmed : []) if (!/^https?:\/\//.test(c?.url ?? "")) e.push(`confirmed "${c?.field}" has no source URL`);
  return e;
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ").slice(0, 300);

export function prBody(issue: { number: number; author: string }, v: Verdict): string {
  const rows = v.confirmed.map((c) => `| ${cell(c.field)} | ${cell(c.value)} | [source](${c.url}) | ${cell(c.quote)} |`);
  const rej = v.rejected.map((r) => `- **${r.field}**: ${r.value}. ${r.reason}`);
  return [
    `Fixes #${issue.number}. Suggested by @${issue.author}.`,
    "",
    "Every change below was checked against the cited page (Rule Zero).",
    "",
    "| Field | Value | Source | Quote |",
    "| --- | --- | --- | --- |",
    ...rows,
    ...(rej.length ? ["", "Not taken:", ...rej] : []),
    "",
    marker(issue.number, issue.author),
  ].join("\n");
}

export function issueComment(issue: { number: number; author: string }, v: Verdict, pr?: string): string {
  const head = pr ? `Thanks @${issue.author}! Opened ${pr} with the changes we could confirm.` : `Thanks @${issue.author}. We couldn't confirm this one yet, so there's no change for now.`;
  const rej = v.rejected.map((r) => `- **${r.field}** (${r.value}): ${r.reason}`);
  return [head, ...(v.comment.trim() ? ["", v.comment.trim()] : []), ...(rej.length ? ["", "Not taken:", ...rej] : []), ...(pr ? [] : ["", "Reply here with a public source and it will be checked again."]), "", marker(issue.number, issue.author)].join("\n");
}

export const coAuthor = (login: string, id: number | null) => `Co-authored-by: ${login} <${id ? `${id}+` : ""}${login}@users.noreply.github.com>`;
