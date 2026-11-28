/**
 * npm run data:notability [-- --dry] [--yc <yc.json> | --no-yc]   (YC dump also via YC_DUMP; default data/_staging/discovery/yc.json)
 * The "known" cut (Samuel ruling 2026-11-18): a YC-connected startup (any tier) stays on the site only if known —
 * any one of, each sourced:
 *   1. found via a non-YC source (VC portfolio, other accelerator, ranking, funding news) in found_via
 *   2. a sourced round of $5M or more
 *   3. YC data: team_size ≥ 10 or top_company (YC dump, matched by website domain; team_size is stored as
 *      headcount with the YC company page as its source)
 * News count is NOT a rule (Samuel: "remove the newscount"). Unknown ones move to data/archive/
 * (scripts/lib/archive.ts). Startups with no YC link are never cut. Also re-checks archived startups and lists
 * any that now qualify (restore with npm run data:unarchive <id>). Idempotent.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isSeq, parse, parseDocument, type YAMLMap, type YAMLSeq } from "yaml";
import { ArchivedStartupFile, type StartupDoc } from "../src/data/files";
import { loadStore } from "../src/data/store";
import { archivePerson, archiveStartup, dropRedirects } from "./lib/archive";
import { get, host, insertKey, sourceKey } from "./lib/doc";
import { dataPath, today } from "./lib/yaml";

const dry = process.argv.includes("--dry");
const ycArg = process.argv.indexOf("--yc");
const YC_DUMP = (ycArg > 0 ? process.argv[ycArg + 1] : undefined) ?? process.env.YC_DUMP ?? dataPath("_staging", "discovery", "yc.json");
const noYc = process.argv.includes("--no-yc");
const now = today();

type Yc = { slug: string; website?: string; team_size?: number | null; top_company?: boolean };
const yc = new Map<string, Yc>();
if (existsSync(YC_DUMP)) {
  for (const c of JSON.parse(readFileSync(YC_DUMP, "utf8")) as Yc[]) if (c.website) yc.set(host(c.website), c);
} else if (!noYc) {
  console.error(`YC dump not found at ${YC_DUMP}. Rule 3 needs it: pass --yc <path> or YC_DUMP=<path> (or --no-yc to use stored headcount only).`);
  process.exit(1);
}
const { store } = loadStore();

const isYcUrl = (u: string) => /(^|\.)ycombinator\.com$/.test(new URL(u).host);
type Verdict = { rule: 1 | 2 | 3 | 0; evidence: string; ycTeam?: { count: number; url: string } };

/** Rules 1–3, offline. */
function offline(s: StartupDoc): Verdict {
  const nonYc = (s.found_via ?? []).find((v) => !isYcUrl(v.url));
  if (nonYc) return { rule: 1, evidence: nonYc.label };
  const big = s.rounds.find((r) => (r.amount_usd_m ?? 0) >= 5);
  if (big) return { rule: 2, evidence: `${big.round} $${big.amount_usd_m}M` };
  const c = s.links.website ? yc.get(host(s.links.website)) : undefined;
  const team = c?.team_size ?? 0;
  if (c && (team >= 10 || c.top_company)) return { rule: 3, evidence: c.top_company ? "YC top company" : `YC team ${team}`, ycTeam: team ? { count: team, url: `https://www.ycombinator.com/companies/${c.slug}` } : undefined };
  const stored = [...s.headcount].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (stored && stored.count >= 10) return { rule: 3, evidence: `headcount ${stored.count}` };
  return { rule: 0, evidence: "" };
}

/* 1. Discovered startups */
// Scope (Samuel 2026-11-18): only YC-connected startups (YC found_via or YC program), any tier. A startup with
// no YC link (hand-researched seed, VC portfolio, news) is never cut.
const isYc = (s: StartupDoc) => (s.found_via ?? []).some((v) => isYcUrl(v.url)) || s.programs.some((p) => p.program === "y-combinator");
const discovered = store.startups.filter(isYc);
const rescued = { 1: 0, 2: 0, 3: 0 };
const cut: { s: StartupDoc; reason: string }[] = [];
const keptIds = new Set(store.startups.filter((s) => !isYc(s)).map((s) => s.id));
let headcounts = 0;
for (const s of discovered) {
  const v = offline(s);
  if (!v.rule) {
    cut.push({ s, reason: "not known: YC-only, YC team < 10, not a YC top company, no $5M round" });
    continue;
  }
  rescued[v.rule]++;
  keptIds.add(s.id);
  // Store the YC team size that rescued it, sourced to the YC company page.
  if (v.rule === 3 && v.ycTeam && !s.headcount.length && !dry) {
    const path = dataPath("startups", `${s.id}.yaml`);
    const d = parseDocument(readFileSync(path, "utf8"));
    const root = d.contents as YAMLMap;
    const key = sourceKey(d, { source_url: v.ycTeam.url, source_title: `${s.name} — Y Combinator company page`, publisher: "Y Combinator", source_kind: "database", retrieved: now, confidence: "high" });
    let hc = get(root, "headcount") as YAMLSeq | undefined;
    if (!isSeq(hc)) {
      insertKey(d, root, "headcount", []);
      hc = get(root, "headcount") as YAMLSeq;
    }
    hc.flow = false;
    hc.items.push(d.createNode({ date: now, count: v.ycTeam.count, source: key, confidence: "high" }));
    writeFileSync(path, d.toString({ lineWidth: 0, minContentWidth: 0 }));
    headcounts++;
  }
}

/* 2. Archive the unknown ones, then people whose startups are all gone */
let people = 0;
let redirects = 0;
if (!dry && cut.length) {
  const listed = new Map<string, string[]>();
  for (const { s, reason } of cut) for (const p of archiveStartup(s.id, reason, now)) listed.set(p, [...(listed.get(p) ?? []), s.id]);
  // A fund partner stays on the firm's team even when their only startup is cut.
  const stillUsed = new Set<string>(store.people.filter((p) => p.affiliations.length).map((p) => p.id));
  for (const s of store.startups) if (keptIds.has(s.id)) {
    s.people.forEach((p) => stillUsed.add(p.person));
    s.rounds.forEach((r) => [...r.leads, ...r.investors].forEach((x) => stillUsed.add(x)));
  }
  for (const [p, ids] of listed) if (!stillUsed.has(p) && archivePerson(p, `only startup(s) archived: ${ids.join(", ")}`, now)) people++;
  redirects = dropRedirects(new Set(cut.map((c) => c.s.id)));
}

/* 3. Re-check the archive: report any that now qualify (never auto-restore) */
const archDir = dataPath("archive", "startups");
const qualify: string[] = [];
let archived = 0;
if (existsSync(archDir))
  for (const f of readdirSync(archDir).filter((x) => x.endsWith(".yaml"))) {
    const r = ArchivedStartupFile.safeParse(parse(readFileSync(join(archDir, f), "utf8")));
    if (!r.success) continue;
    archived++;
    if (cut.some((c) => c.s.id === r.data.id)) continue;
    const v = offline(r.data);
    if (v.rule) qualify.push(`${r.data.id} (${v.evidence})`);
  }

const remaining = store.startups.filter((s) => keptIds.has(s.id));
const ycOnly = remaining.filter((s) => (s.found_via ?? []).length && (s.found_via ?? []).every((v) => isYcUrl(v.url))).length;
const ycAny = remaining.filter((s) => (s.found_via ?? []).some((v) => isYcUrl(v.url)) || s.programs.some((p) => p.program === "y-combinator")).length;
console.log(`${dry ? "[dry] " : ""}checked ${discovered.length} YC-connected; rescued: rule1 non-YC source ${rescued[1]}, rule2 $5M round ${rescued[2]}, rule3 YC team/top ${rescued[3]}; cut ${cut.length}`);
console.log(`archived now ${dry ? "(dry)" : `${cut.length} startups, ${people} people, ${redirects} redirects dropped, ${headcounts} YC team sizes stored`}; archive total ${archived}`);
console.log(`remaining ${remaining.length}: YC-backed ${ycAny} (${Math.round((100 * ycAny) / remaining.length)}%), YC-only found_via ${ycOnly} (${Math.round((100 * ycOnly) / remaining.length)}%)`);
console.log(`archived that now qualify (npm run data:unarchive <id>): ${qualify.length ? qualify.join(", ") : "none"}`);
