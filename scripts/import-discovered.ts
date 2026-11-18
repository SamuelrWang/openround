/**
 * npm run data:discovered [-- --dir data/_staging/cleanup] [--dry]
 * Writes the cleaned discovery list as `tier: discovered` startup files (name, website, category, tags,
 * one-liner with its source, found_via, optional sourced founding year, review flags).
 *   · websites.json: a proven website (and, where the old one came from a directory, the new one-liner)
 *     is applied; entries with no proven website go to held.json, not onto the site; entries whose
 *     status_note quotes an acquisition, listing or shutdown move to dropped.json with that evidence.
 *     Unverified notes are not acted on (kept as a review flag).
 *   · Never overwrites a file: a slug collision with a different company gets a domain suffix (logged);
 *     the same company (same domain) already on file is skipped.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadStore } from "../src/data/store";
import { arg } from "./lib/http";
import { clean, dataPath, today, writeStartup } from "./lib/yaml";

interface Via {
  source: string;
  url: string;
  retrieved?: string;
}
interface Entry {
  id: string;
  name: string;
  website: string | null;
  category: string;
  tags: string[];
  one_liner: string | null;
  one_liner_source: string | null;
  founded: number | null;
  founded_source: string | null;
  flags: string[];
  found_via: Via[];
  domain?: string;
  [k: string]: unknown;
}
interface Fix {
  id: string;
  name: string;
  website: string | null;
  website_source: string | null;
  one_liner: string | null;
  one_liner_source: string | null;
  founded: number | null;
  founded_source: string | null;
  status_note: string | null;
}

const dir = arg("dir") ?? "data/_staging/cleanup";
const dry = process.argv.includes("--dry");
const now = today();
const cleaned: Entry[] = JSON.parse(readFileSync(join(dir, "cleaned.json"), "utf8"));
const fixes = new Map<string, Fix>((JSON.parse(readFileSync(join(dir, "websites.json"), "utf8")) as Fix[]).map((f) => [f.id, f]));
const droppedPath = join(dir, "dropped.json");
const dropped: unknown[] = existsSync(droppedPath) ? JSON.parse(readFileSync(droppedPath, "utf8")) : [];

/** An exit stated on an opened page: exit words plus quoted or titled evidence, and nothing hedged. */
const EXIT = /acquir|acquisition|purchas|bought|shut down|wound|wind-down|wind down|out of business|dissolved|bankrupt|merged|merge with|part of|joined|joining|hired by|assets sold|\bipo\b|listed on/i;
const EVIDENCE = /['"“‘]|page titled|footer|title '/;
const HEDGED = /unverified|search results? only|search result title|not opened|not seen|page does not name|per search/i;
const RENAME = /^(Renamed|Rebranded|Pivoted)/i;
const exitEvidence = (note: string | null) => !!note && EXIT.test(note) && EVIDENCE.test(note) && !HEDGED.test(note) && !RENAME.test(note);

const host = (u?: string | null) => {
  try {
    return u ? new URL(u).host.replace(/^www\./, "").toLowerCase() : "";
  } catch {
    return "";
  }
};
/** Notes sometimes follow the URL ("https://a.com (redirects to …)"): keep the URL only. */
const firstUrl = (s: string | null) => {
  const u = s?.trim().split(/\s+/)[0] ?? "";
  try {
    return /^https?:\/\//.test(u) ? new URL(u).toString() : null;
  } catch {
    return null;
  }
};
const year = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && /^\d{4}/.test(v) ? Number(v.slice(0, 4)) : undefined);
/**
 * The URL slug comes from the name. Only a real collision adds a suffix, the shortest that
 * disambiguates: the domain's TLD, then the category, then both.
 */
export function nameSlug(name: string, website: string, category: string, taken: Set<string>) {
  const base = slug(name) || slug(website.split(".")[0]);
  const tld = slug(website.split(".").pop() ?? "");
  for (const c of [base, `${base}-${tld}`, `${base}-${category}`, `${base}-${tld}-${category}`]) if (c && !taken.has(c) && !existsSync(dataPath("startups", `${c}.yaml`))) return c;
  let n = 2;
  while (taken.has(`${base}-${n}`) || existsSync(dataPath("startups", `${base}-${n}.yaml`))) n++;
  return `${base}-${n}`;
}
const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const { store } = loadStore();
const cats = new Set(store.categories.map((c) => c.id));
const trackedHosts = new Set(store.startups.map((s) => host(s.links.website)));
const taken = new Set([...store.startups.map((s) => s.id), ...store.people.map((p) => p.id), ...store.investors.map((i) => i.id)]);

const held: unknown[] = [];
const log = { written: 0, alreadyTracked: [] as string[], collisions: [] as string[], held: 0, dropped: 0, applied: 0, oneLiners: 0, skipped: [] as string[] };
const byCategory: Record<string, number> = {};

for (const e of cleaned) {
  const fix = fixes.get(e.id);
  let website = firstUrl(e.website);
  let websiteSource: string | null = null;
  let oneLiner = e.one_liner;
  let oneLinerSource = firstUrl(e.one_liner_source);
  const flags = new Set(e.flags ?? []);

  if (fix) {
    if (exitEvidence(fix.status_note)) {
      dropped.push({ ...e, keep: false, drop_reason: "status_note", drop_evidence: fix.status_note });
      log.dropped++;
      continue;
    }
    if (!fix.website) {
      held.push({ ...e, held_reason: "no proven website", status_note: fix.status_note });
      log.held++;
      continue;
    }
    website = firstUrl(fix.website);
    websiteSource = firstUrl(fix.website_source);
    flags.delete("website_bad");
    flags.delete("website_mismatch");
    log.applied++;
    if (fix.one_liner && fix.one_liner_source && (flags.has("one_liner_from_directory") || !oneLiner)) {
      oneLiner = fix.one_liner;
      oneLinerSource = firstUrl(fix.one_liner_source);
      flags.delete("one_liner_from_directory");
      flags.delete("needs_one_liner");
      log.oneLiners++;
    }
    if (fix.status_note) flags.add("status_note_unverified");
  }

  if (!e.name?.trim() || !website || !oneLiner || !oneLinerSource || !cats.has(e.category)) {
    held.push({ ...e, held_reason: !e.name?.trim() ? "no name" : !website ? "no website" : !oneLiner || !oneLinerSource ? "no sourced one-liner" : `unknown category ${e.category}` });
    log.held++;
    continue;
  }
  const h = host(website);
  if (trackedHosts.has(h)) {
    log.alreadyTracked.push(`${e.name} (${h})`);
    continue;
  }

  const id = nameSlug(e.name, h, e.category, taken);
  if (id !== slug(e.name)) log.collisions.push(`${slug(e.name)} → ${id} (${h})`);
  taken.add(id);
  trackedHosts.add(h);

  // Sources: the one-liner's page, the website proof, the founding year's page
  const sources: Record<string, unknown> = {};
  const fieldSources: Record<string, string> = {};
  const key = (url: string, title: string) => {
    for (const [k, v] of Object.entries(sources)) if ((v as { url: string }).url === url) return k;
    const base = slug(host(url) || "source") || "source";
    let k = base;
    for (let n = 2; k in sources; n++) k = `${base}-${n}`;
    sources[k] = { url, title, publisher: host(url), kind: host(url) === h ? "company" : "database", retrieved: now };
    return k;
  };
  const oneKey = key(oneLinerSource, `${e.name} — one-liner source`);
  if (websiteSource) fieldSources["links.website"] = key(websiteSource, `${e.name} — website`);
  let founded: number | undefined;
  const fy = year(e.founded);
  const fs = firstUrl(e.founded_source);
  if (fy && fs) {
    founded = fy;
    e.founded_source = fs;
    fieldSources.founded = key(e.founded_source, `${e.name} — founding year`);
  }
  const via = (e.found_via ?? []).filter((v) => firstUrl(v.url)).map((v) => ({ label: v.source, url: firstUrl(v.url)!, retrieved: /^\d{4}-\d{2}-\d{2}$/.test(v.retrieved ?? "") ? v.retrieved! : now }));
  if (!via.length) {
    held.push({ ...e, held_reason: "no found_via page" });
    log.held++;
    continue;
  }

  const doc = clean({
    tier: "discovered",
    id,
    name: e.name,
    one_liner: oneLiner.length > 90 ? `${oneLiner.slice(0, 89).trimEnd()}…` : oneLiner,
    category: e.category,
    tags: [...new Set((e.tags ?? []).map((t) => t.toLowerCase().replace(/[^a-z0-9 &+.-]/g, "").trim()).filter(Boolean))],
    founded,
    links: { website },
    last_verified: via.reduce((a, v) => (v.retrieved > a ? v.retrieved : a), ""),
    source: oneKey,
    confidence: host(oneLinerSource) === h ? "high" : "medium",
    found_via: via,
    review: [...flags].sort(),
    field_sources: Object.keys(fieldSources).length ? fieldSources : undefined,
    sources,
  }) as Record<string, unknown> & { id: string };
  if (oneLiner.length > 90) (doc.review as string[]).push("one_liner_truncated");
  if (!dry) writeStartup(doc);
  log.written++;
  byCategory[e.category] = (byCategory[e.category] ?? 0) + 1;
}

if (!dry) {
  writeFileSync(join(dir, "held.json"), `${JSON.stringify(held, null, 2)}\n`);
  writeFileSync(droppedPath, `${JSON.stringify(dropped, null, 2)}\n`);
  writeFileSync(join(dir, "import-log.md"), [`# Discovered import (${now})`, "", `Written ${log.written}; websites applied ${log.applied} (one-liners replaced ${log.oneLiners}); held ${log.held}; dropped with exit evidence ${log.dropped}; already tracked ${log.alreadyTracked.length}; slug collisions ${log.collisions.length}.`, "", "## Slug collisions", ...log.collisions.map((c) => `- ${c}`), "", "## Already tracked (same domain)", ...log.alreadyTracked.map((c) => `- ${c}`), ""].join("\n"));
}
console.log(`${dry ? "[dry] " : ""}written ${log.written}, held ${log.held}, dropped ${log.dropped}, already tracked ${log.alreadyTracked.length}, collisions ${log.collisions.length}, websites applied ${log.applied} (one-liners ${log.oneLiners})`);
console.log(Object.entries(byCategory).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", "));
