/**
 * npm run data:firm-tiers [-- --dry] [--staging <dir>]
 * Firm reputation tiers (Samuel agreed 2026-11-18), before any portfolio sweep.
 *  1. Reads staged firms (data/_staging/firms/*.json, format in the firm-sourcing brief), dedupes them by website
 *     domain, then normalised name, and matches them to data/investors the same way. New firms become investor
 *     files sourced to the page that listed them.
 *  2. Tiers every investor:
 *     1 = a found_via source is a curated ranking (data/firm-rankings.yaml); tier_source = that page
 *     2 = led ≥ 3 or in ≥ 8 rounds in data/startups, or a sourced fund / AUM ≥ $100M
 *     3 = the rest
 *  New firms get an investor file only in tier 1 or 2; new tier-3 firms go to data/archive/firms.json (sourced).
 *  Minimal edits (yaml Document insertions). Idempotent.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse, parseDocument, type YAMLMap } from "yaml";
import { INVESTOR_KEY_ORDER } from "../src/data/files";
import { loadStore } from "../src/data/store";
import { host, insertKey, normName, plain, slug, sourceKey } from "./lib/doc";
import { arg } from "./lib/http";
import { dataPath, today, writeInvestor } from "./lib/yaml";

const dry = process.argv.includes("--dry");
const stagingDir = arg("staging") ?? dataPath("_staging", "firms");
const ORDER = INVESTOR_KEY_ORDER;
const TYPES = new Set(["vc", "cvc", "accelerator", "incubator", "studio", "family-office", "angel-syndicate", "other"]);

type Via = { source: string; url: string; retrieved: string };
type Staged = { name: string; website?: string | null; type?: string; hq?: string | null; portfolio_url?: string | null; found_via: Via | Via[] };
type Firm = { name: string; website?: string; type: string; hq?: string; portfolio?: string; via: Via[] };

const rankings = (parse(readFileSync(dataPath("firm-rankings.yaml"), "utf8")) as { name: string; why: string; match: string[] }[]) ?? [];
// Strict: match on the source URL only, never the free-text source name.
const rankingOf = (v: Via) => rankings.find((r) => r.match.some((m) => v.url.toLowerCase().includes(m.toLowerCase())));

/* 1. Staged firms, deduped */
const staged: Firm[] = [];
const byDomain = new Map<string, Firm>();
const byName = new Map<string, Firm>();
let read = 0;
if (existsSync(stagingDir))
  for (const f of readdirSync(stagingDir).filter((x) => x.endsWith(".json")).sort()) {
    let list: Staged[];
    try {
      list = JSON.parse(readFileSync(join(stagingDir, f), "utf8"));
    } catch {
      console.warn(`skip ${f}: not valid JSON (agent may be mid-write)`);
      continue;
    }
    for (const s of Array.isArray(list) ? list : []) {
      if (!s?.name || !s.found_via) continue;
      read++;
      const via = (Array.isArray(s.found_via) ? s.found_via : [s.found_via]).filter((v) => v?.url && v.retrieved);
      if (!via.length) continue;
      const d = s.website ? host(s.website) : "";
      const n = normName(s.name);
      const hit = (d && byDomain.get(d)) || byName.get(n);
      if (hit) {
        for (const v of via) if (!hit.via.some((x) => x.url === v.url)) hit.via.push(v);
        hit.website ??= s.website ?? undefined;
        hit.portfolio ??= s.portfolio_url ?? undefined;
        hit.hq ??= s.hq ?? undefined;
        continue;
      }
      const firm: Firm = { name: s.name, website: s.website ?? undefined, type: TYPES.has(s.type ?? "") ? s.type! : "other", hq: s.hq ?? undefined, portfolio: s.portfolio_url ?? undefined, via };
      staged.push(firm);
      if (d) byDomain.set(d, firm);
      byName.set(n, firm);
    }
  }

/* 2. Match to data/investors; create new ones */
const { store } = loadStore();
// A website matches only when exactly one investor uses that host (a parent and its arm can share one, e.g. YC / YC Continuity).
const hostCount = new Map<string, number>();
for (const i of store.investors) if (i.links.website) hostCount.set(host(i.links.website), (hostCount.get(host(i.links.website)) ?? 0) + 1);
const invByDomain = new Map(store.investors.filter((i) => i.links.website && hostCount.get(host(i.links.website)) === 1).map((i) => [host(i.links.website!), i.id]));
const invByName = new Map(store.investors.map((i) => [normName(i.name), i.id]));
// Folded duplicates and non-investor names (data/investor-aliases.yaml) never become new files.
const aliasPath = dataPath("investor-aliases.yaml");
const aliasDoc = (existsSync(aliasPath) ? parse(readFileSync(aliasPath, "utf8")) : {}) as { aliases?: { name: string; id: string }[]; not_investors?: string[] };
for (const a of aliasDoc.aliases ?? []) if (!invByName.has(normName(a.name))) invByName.set(normName(a.name), a.id);
const notInvestor = new Set((aliasDoc.not_investors ?? []).map(normName));
const taken = new Set([...store.investors.map((i) => i.id), ...store.people.map((p) => p.id), ...store.startups.map((s) => s.id)]);
const firmOf = new Map<string, Firm>(); // investor id → staged firm
const created: string[] = [];
const archived: Record<string, unknown>[] = [];
for (const f of staged) {
  if (notInvestor.has(normName(f.name))) continue;
  let id = (f.website && invByDomain.get(host(f.website))) || invByName.get(normName(f.name));
  if (!id) {
    const base = slug(f.name) || "firm";
    id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    // A new firm has no rounds or funds in our data yet, so only a ranking can lift it above tier 3. New tier-3
    // firms are directory filler: kept in data/archive/firms.json (sourced), no investor file.
    if (!f.via.some(rankingOf)) {
      archived.push({ name: f.name, website: f.website ?? null, type: f.type, hq: f.hq ?? null, portfolio_url: f.portfolio ?? null, found_via: f.via, reputation_tier: 3, archived_on: today() });
      continue;
    }
    taken.add(id);
    const v = f.via[0];
    if (!dry)
      writeInvestor({ id, name: f.name, type: f.type, ...(f.hq ? { hq: f.hq } : {}), ...(f.website ? { links: { website: f.website } } : {}), source: "first-seen", confidence: "medium", sources: { "first-seen": { url: v.url, title: v.source, publisher: v.source, kind: "database", retrieved: v.retrieved } } });
    created.push(id);
  }
  // Several staged entries can resolve to one investor (folded duplicates): keep every source so a ranking is not lost.
  const prev = firmOf.get(id);
  if (prev) for (const v of f.via) { if (!prev.via.some((x) => x.url === v.url)) prev.via.push(v); }
  else firmOf.set(id, f);
}

/* 3. Round counts from data/startups */
const led = new Map<string, number>();
const inRounds = new Map<string, number>();
for (const s of store.startups)
  for (const r of s.rounds) {
    for (const x of r.leads) led.set(x, (led.get(x) ?? 0) + 1);
    for (const x of new Set([...r.leads, ...r.investors])) inRounds.set(x, (inRounds.get(x) ?? 0) + 1);
  }

/* 4. Tier every investor */
const ids = [...new Set([...store.investors.map((i) => i.id), ...created])];
const count = { 1: 0, 2: 0, 3: 0 };
const withPortfolio = { 1: 0, 2: 0 };
const top: { id: string; tier: 1 | 2; domain: string }[] = [];
let changed = 0;
for (const id of ids) {
  const path = dataPath("investors", `${id}.yaml`);
  if (dry && !existsSync(path)) {
    // dry run: a would-be new firm, tiered from staging only
    const f = firmOf.get(id)!;
    const rank = f.via.find(rankingOf);
    const t = rank ? 1 : 3;
    count[t]++;
    if (t === 1) {
      if (f.portfolio) withPortfolio[1]++;
      top.push({ id, tier: 1, domain: f.website ? host(f.website) : "" });
    }
    continue;
  }
  const text = readFileSync(path, "utf8");
  const d = parseDocument(text);
  const root = d.contents as YAMLMap;
  const inv = plain(root) as { links?: { website?: string }; funds?: { size_usd_m?: number; source: string }[]; aum_usd_m?: number; portfolio_url?: string; reputation_tier?: number; tier_source?: string; sources?: Record<string, { url: string }> };
  const f = firmOf.get(id);
  const rank = f?.via.map((v) => ({ v, r: rankingOf(v) })).find((x) => x.r);
  // No ranking in this staging dir: a stored tier 1 whose tier_source is still a curated ranking stays.
  const storedUrl = inv.tier_source ? inv.sources?.[inv.tier_source]?.url : undefined;
  const storedRank = !rank && inv.reputation_tier === 1 && storedUrl ? rankingOf({ source: "", url: storedUrl, retrieved: "" }) : undefined;
  const l = led.get(id) ?? 0;
  const n = inRounds.get(id) ?? 0;
  const fund = (inv.funds ?? []).find((x) => (x.size_usd_m ?? 0) >= 100);
  let tier: 1 | 2 | 3;
  let reason: string;
  let tierSource: string | undefined;
  if (rank) {
    tier = 1;
    tierSource = sourceKey(d, { source_url: rank.v.url, source_title: rank.v.source, publisher: rank.r!.name, source_kind: "press", retrieved: rank.v.retrieved, confidence: "high" });
    reason = `on ${rank.r!.name}`;
  } else if (storedRank) {
    tier = 1;
    tierSource = inv.tier_source;
    reason = `on ${storedRank.name}`;
  } else if (l >= 3 || n >= 8) {
    tier = 2;
    reason = `computed from data/startups: led ${l} rounds, in ${n}`;
  } else if (fund || (inv.aum_usd_m ?? 0) >= 100) {
    tier = 2;
    reason = fund ? `fund of $${fund.size_usd_m}M (source ${fund.source})` : `AUM $${inv.aum_usd_m}M`;
  } else {
    tier = 3;
    reason = `computed from data/startups: led ${l} rounds, in ${n}; no ranking, no fund ≥ $100M`;
  }
  const set = (k: string, v: unknown) => {
    if (v === undefined) {
      if (root.has(k)) root.delete(k);
    } else if (root.has(k)) root.set(k, v);
    else insertKey(d, root, k, v, ORDER);
  };
  if (f?.portfolio && !inv.portfolio_url) set("portfolio_url", f.portfolio);
  const validSite = (u?: string) => !!u && /^https?:\/\/[^\s,;]+$/.test(u) && (() => { try { new URL(u); return true; } catch { return false; } })();
  if (f?.website && validSite(f.website) && !inv.links?.website) {
    const links = root.get("links", true) as YAMLMap | undefined;
    if (links) links.set("website", f.website);
    else insertKey(d, root, "links", { website: f.website }, ORDER);
  }
  set("reputation_tier", tier);
  set("tier_reason", reason);
  set("tier_source", tierSource);
  count[tier]++;
  if (tier !== 3) {
    if (f?.portfolio || inv.portfolio_url) withPortfolio[tier]++;
    const site = f?.website ?? inv.links?.website;
    top.push({ id, tier, domain: site ? host(site) : "" });
  }
  const out = d.toString({ lineWidth: 0, minContentWidth: 0 });
  if (out !== text) {
    changed++;
    if (!dry) writeFileSync(path, out);
  }
}

/* Archive of new tier-3 firms: rewritten whole each run (merged with what is there, by domain then name) */
const archivePath = dataPath("archive", "firms.json");
const prior = existsSync(archivePath) ? (JSON.parse(readFileSync(archivePath, "utf8")) as { name: string; website?: string | null }[]) : [];
const keyOf = (x: { name: string; website?: string | null }) => (x.website ? host(x.website) : "") || normName(x.name);
const merged = new Map(prior.map((x) => [keyOf(x), x]));
for (const x of archived as { name: string; website?: string | null }[]) if (!merged.has(keyOf(x))) merged.set(keyOf(x), x);
for (const id of created) {
  const f = firmOf.get(id)!;
  merged.delete(keyOf({ name: f.name, website: f.website }));
}
if (!dry) {
  mkdirSync(dataPath("archive"), { recursive: true });
  writeFileSync(archivePath, `${JSON.stringify([...merged.values()].sort((a, b) => a.name.localeCompare(b.name)), null, 2)}\n`);
}

/* 5. Tier-1/2 firms whose portfolio was already swept (a startup's found_via points at the firm's site) */
const sweptHosts = new Set<string>();
for (const s of store.startups) for (const v of s.found_via ?? []) sweptHosts.add(host(v.url));
const swept = top.filter((t) => t.domain && sweptHosts.has(t.domain));

const newTier = (t: 1 | 2) => top.filter((x) => x.tier === t && created.includes(x.id)).length;
console.log(`${dry ? "[dry] " : ""}staged firms read ${read}, unique ${staged.length}: already known ${staged.length - created.length - archived.length}; new tier 1 ${newTier(1)}, new tier 2 ${newTier(2)}, new tier 3 archived ${archived.length} (data/archive/firms.json total ${merged.size})`);
console.log(`tiers: 1 = ${count[1]}, 2 = ${count[2]}, 3 = ${count[3]}; investor files changed ${changed}`);
console.log(`tier 1/2 with a website: ${top.filter((t) => t.domain).length}/${top.length}; new tier 1 ${newTier(1)} + known tier 1 ${count[1] - newTier(1)}, known tier 2 ${count[2] - newTier(2)}, known tier 3 ${count[3]}`);
console.log(`tier 1/2 with portfolio_url: ${withPortfolio[1]}/${count[1]} and ${withPortfolio[2]}/${count[2]}`);
console.log(`tier 1/2 already swept (${swept.length}): ${swept.map((s) => `${s.id} (t${s.tier})`).join(", ") || "none"}`);
