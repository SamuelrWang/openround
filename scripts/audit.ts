/**
 * npm run data:audit
 * Rule Zero worklist for VERIFY agents: every fact whose support is weaker than an opened primary page.
 * Writes data/_staging/audit-<date>/worklist.json (and worklist.md) — one task per fact, with the
 * target, the value, the current source and why it needs re-checking. Read-only on data/.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { SourceDoc } from "../src/data/files";
import { loadStore } from "../src/data/store";
import { dataPath, today } from "./lib/yaml";

interface Task {
  target: string;
  value: unknown;
  source?: { url: string; publisher?: string; kind: string };
  reasons: string[];
}

const DATABASES = /wikipedia|crunchbase|pitchbook|dealroom|sacra|cb insights|tracxn|multiples|clay|seedtable|startupintros|getlatka|growjo|owler|zoominfo|craft\.co|contrary/i;
const host = (u: string) => {
  try {
    return new URL(u).host.replace(/^www\./, "");
  } catch {
    return "";
  }
};

function weakness(s: SourceDoc | undefined, confidence: string): string[] {
  if (!s) return ["no source"];
  const r: string[] = [];
  if (/wikipedia/i.test(`${s.publisher} ${s.url}`)) r.push("wikipedia-only");
  else if (s.kind === "database" || DATABASES.test(`${s.publisher ?? ""} ${host(s.url)}`)) r.push("database-only");
  if (confidence === "medium") r.push("medium confidence (single press article, database or search snippet)");
  if (confidence === "low") r.push("low confidence");
  return r;
}

const { store } = loadStore();
const tasks: Task[] = [];
const add = (target: string, value: unknown, s: SourceDoc | undefined, reasons: string[]) => reasons.length && tasks.push({ target, value, source: s && { url: s.url, publisher: s.publisher, kind: s.kind }, reasons });

for (const d of store.startups) {
  const f = `startups/${d.id}.yaml`;
  const src = (field: string) => d.sources[d.field_sources?.[field] ?? d.source];
  const conf = d.confidence;
  for (const field of ["founded", "hq", "stage", "valuation_usd_m", "total_raised_usd_m", "one_liner"] as const) {
    if (d[field] === undefined) continue;
    add(`${f}#${field}`, d[field], src(field), weakness(src(field), conf));
  }
  if (d.founded === undefined) add(`${f}#founded`, null, undefined, ["no sourced founding year"]);
  // Website: confirmed when some source, or the logo, came from the company's own domain
  const site = host(d.links.website);
  const own = Object.values(d.sources).some((s) => host(s.url).endsWith(site)) || (d.logo && host(d.logo.source_url).endsWith(site));
  if (!own) add(`${f}#links.website`, d.links.website, undefined, ["website never confirmed by an opened page on that domain"]);
  for (const r of d.rounds) add(`${f}#rounds[${r.round} ${r.date}]`, { amount_usd_m: r.amount_usd_m, valuation_usd_m: r.valuation_usd_m, leads: r.leads, investors: r.investors }, d.sources[r.source], weakness(d.sources[r.source], r.confidence));
  for (const p of d.people) add(`${f}#people[${p.person}]`, { role: p.role, founder: p.founder }, d.sources[p.source], weakness(d.sources[p.source], p.confidence));
  if (!d.people.some((p) => p.founder)) add(`${f}#people`, null, undefined, ["no sourced founder"]);
}
for (const p of store.people)
  for (const e of p.experience) add(`people/${p.id}.yaml#experience[${e.org}]`, e.role, p.sources[e.source], weakness(p.sources[e.source], e.confidence));
for (const c of store.candidates)
  c.items.forEach((x) => x.decision !== "included" && !x.source_url && tasks.push({ target: `candidates/${c.category}.yaml#${x.name}`, value: `${x.decision}: ${x.reason}`, reasons: ["decision without a source page"] }));

const run = `audit-${today()}`;
const dir = dataPath("_staging", run);
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "worklist.json"), `${JSON.stringify({ run, created: today(), tasks }, null, 2)}\n`);
const byReason = new Map<string, number>();
for (const t of tasks) for (const r of t.reasons) byReason.set(r, (byReason.get(r) ?? 0) + 1);
writeFileSync(join(dir, "worklist.md"), [`# Verify worklist (${today()})`, "", `${tasks.length} facts to re-check. Brief: docs/agents/verify.md`, "", ...[...byReason].sort((a, b) => b[1] - a[1]).map(([r, n]) => `- ${n} × ${r}`), "", ...tasks.slice(0, 2000).map((t) => `- [ ] ${t.target} — ${t.reasons.join("; ")}${t.source ? ` — ${t.source.url}` : ""}`)].join("\n") + "\n");
console.log(`${tasks.length} facts need verification → data/_staging/${run}/worklist.json`);
for (const [r, n] of [...byReason].sort((a, b) => b[1] - a[1])) console.log(`  ${n} × ${r}`);
