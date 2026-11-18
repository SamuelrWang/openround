/**
 * npx tsx scripts/backfill-conflicts.ts [--dry]
 * One-off for runs merged before the pick rule (Samuel ruling 2026-11-18: "Just pick one"). Replays every
 * data/_staging/<run>/conflicts.md line that has a sourced candidate (field disagreements, file-vs-run values,
 * round amount / valuation), takes full provenance from that run's staging JSON, and applies scripts/lib/pick.ts:
 * an empty field gets the best-sourced value; a filled one is replaced only by a strictly better source. Every
 * losing value goes to review as an alt: line. Free-text "left empty" notes carry no sourced candidate, so they
 * are not touched (Rule Zero). Run npm run data:promote afterwards.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isMap, isSeq, parseDocument, type Document, type YAMLMap, type YAMLSeq } from "yaml";
import { loadStore } from "../src/data/store";
import { get, host, insertKey, plain, sourceKey, type Prov } from "./lib/doc";
import { altLine, beats, pickBest, provOf, type PickCtx } from "./lib/pick";
import { dataPath } from "./lib/yaml";

const dry = process.argv.includes("--dry");
const { store } = loadStore();
const investorHosts = new Set(store.investors.map((i) => (i.links.website ? host(i.links.website) : "")).filter(Boolean));
const LINKS = new Set(["website", "careers", "x", "linkedin", "github", "youtube"]);
type Fact = Prov & { value: unknown };
type Round = Prov & { round: string; date: string; amount_usd_m?: number; valuation_usd_m?: number };
type Run = { startups?: { id: string; fields?: Record<string, Fact>; rounds?: Round[] }[] };

const open = new Map<string, Document>();
const doc = (id: string) => {
  const path = dataPath("startups", `${id}.yaml`);
  if (!existsSync(path)) return undefined;
  if (!open.has(path)) open.set(path, parseDocument(readFileSync(path, "utf8")));
  return open.get(path)!;
};
const stats = { filled: 0, replaced: 0, kept: 0, rounds: 0, noSource: 0 };
const done = new Set<string>();

function review(d: Document, lines: string[]) {
  const root = d.contents as YAMLMap;
  let r = get(root, "review") as YAMLSeq | undefined;
  if (!isSeq(r)) {
    insertKey(d, root, "review", []);
    r = get(root, "review") as YAMLSeq;
    r.flow = false;
  }
  const have = new Set(r.items.map((x) => String(plain(x))));
  for (const l of lines) if (!have.has(l)) r.items.push(d.createNode(l));
}

function applyField(id: string, k: string, candidates: Fact[]) {
  const d = doc(id);
  if (!d || !candidates.length) return;
  const root = d.contents as YAMLMap;
  const ctx: PickCtx = { website: (plain(get(root, "links")) as { website?: string } | undefined)?.website, investorHosts };
  const field = LINKS.has(k) ? `links.${k}` : k;
  const target = LINKS.has(k) ? (get(root, "links") as YAMLMap | undefined) : root;
  const best = pickBest(candidates, ctx);
  const alts = candidates.filter((c) => JSON.stringify(c.value) !== JSON.stringify(best.value)).map((c) => altLine(field, c.value, c.source_url));
  const fsMap = () => {
    let m = get(root, "field_sources") as YAMLMap | undefined;
    if (!isMap(m)) {
      insertKey(d, root, "field_sources", {});
      m = get(root, "field_sources") as YAMLMap;
    }
    return m;
  };
  const existing = isMap(target) ? plain(target.get(k, true)) : undefined;
  if (existing === undefined) {
    if (LINKS.has(k) && !isMap(target)) insertKey(d, root, "links", { [k]: best.value });
    else if (LINKS.has(k)) target!.set(k, best.value);
    else insertKey(d, root, k, best.value);
    fsMap().set(field, sourceKey(d, best));
    stats.filled++;
  } else if (JSON.stringify(existing) !== JSON.stringify(best.value)) {
    const cur = provOf(plain(get(root, "sources")) as Record<string, { url: string; kind?: string; publisher?: string }>, plain((get(root, "field_sources") as YAMLMap | undefined)?.get?.(field)) as string | undefined);
    if (cur && beats(best, cur, ctx)) {
      target!.set(k, best.value);
      fsMap().set(field, sourceKey(d, best));
      alts.push(altLine(field, existing, cur.source_url));
      stats.replaced++;
    } else {
      alts.push(altLine(field, best.value, best.source_url));
      stats.kept++;
    }
  }
  review(d, alts);
}

function applyRound(id: string, r: Round, label: "amount" | "valuation") {
  const d = doc(id);
  if (!d) return;
  const root = d.contents as YAMLMap;
  const rounds = get(root, "rounds") as YAMLSeq | undefined;
  const key = label === "amount" ? "amount_usd_m" : "valuation_usd_m";
  const match = rounds?.items.find((it) => {
    const v = plain(it) as { round: string; date: string };
    return v.round === r.round && (v.date === r.date || v.date.slice(0, 7) === r.date.slice(0, 7));
  }) as YAMLMap | undefined;
  if (!match || r[key] === undefined) return;
  const v = plain(match) as { source?: string; confidence?: "high" | "medium" | "low" } & Record<string, unknown>;
  if (v[key] === undefined || v[key] === r[key]) return;
  const ctx: PickCtx = { website: (plain(get(root, "links")) as { website?: string } | undefined)?.website, investorHosts };
  const cur = provOf(plain(get(root, "sources")) as Record<string, { url: string; kind?: string; publisher?: string }>, v.source, v.confidence);
  if (cur && beats(r, cur, ctx)) {
    match.set(key, r[key]);
    match.set("source", sourceKey(d, r));
    match.set("confidence", r.confidence);
    review(d, [altLine(`${r.round} ${r.date} ${label}`, v[key], cur.source_url)]);
    stats.replaced++;
  } else {
    review(d, [altLine(`${r.round} ${r.date} ${label}`, r[key], r.source_url)]);
    stats.kept++;
  }
  stats.rounds++;
}

const staging = dataPath("_staging");
for (const run of readdirSync(staging).sort()) {
  const cpath = join(staging, run, "conflicts.md");
  if (!existsSync(cpath)) continue;
  const facts = new Map<string, Fact[]>(); // id|field → staged facts
  const rounds = new Map<string, Round[]>(); // id → staged rounds
  for (const f of readdirSync(join(staging, run)).filter((x) => x.endsWith(".json"))) {
    let j: Run;
    try {
      j = JSON.parse(readFileSync(join(staging, run, f), "utf8"));
    } catch {
      continue;
    }
    for (const s of Array.isArray(j?.startups) ? j.startups : []) {
      for (const [k, v] of Object.entries(s.fields ?? {})) if (v?.source_url) facts.set(`${s.id}|${k}`, [...(facts.get(`${s.id}|${k}`) ?? []), v]);
      if (s.rounds?.length) rounds.set(s.id, [...(rounds.get(s.id) ?? []), ...s.rounds]);
    }
  }
  for (const line of readFileSync(cpath, "utf8").split("\n")) {
    const f = line.match(/^- \*\*([a-z0-9-]+)\.(?:links\.)?([a-z_]+)\*\*: (sources disagree|file has)/);
    if (f) {
      const [, id, k] = f;
      const key = `${id}|${k}`;
      if (done.has(key)) continue;
      const cands = facts.get(key) ?? [];
      if (!cands.length) {
        stats.noSource++;
        continue;
      }
      done.add(key);
      applyField(id, k, cands);
      continue;
    }
    const r = line.match(/^- \*\*([a-z0-9-]+) (.+?) (\d{4}(?:-\d{2}(?:-\d{2})?)?) (amount|valuation)\*\*: file has [^,]+, run found \S+ \((\S+)\)$/);
    if (r) {
      const [, id, round, date, label, url] = r;
      const key = `${id}|${round}|${date}|${label}`;
      if (done.has(key)) continue;
      const staged = (rounds.get(id) ?? []).find((x) => x.round === round && x.date === date && x.source_url === url);
      if (!staged) {
        stats.noSource++;
        continue;
      }
      done.add(key);
      applyRound(id, staged, label as "amount" | "valuation");
    }
  }
}

if (!dry) for (const [path, d] of open) {
  const out = d.toString({ lineWidth: 0, minContentWidth: 0 });
  if (out !== readFileSync(path, "utf8")) writeFileSync(path, out);
}
console.log(`${dry ? "[dry] " : ""}fields filled ${stats.filled}, replaced by better source ${stats.replaced}, kept (alt recorded) ${stats.kept}, round lines ${stats.rounds}, lines without a sourced candidate ${stats.noSource}; files ${open.size}`);
