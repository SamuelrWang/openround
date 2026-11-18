/**
 * npm run data:programs [-- --dry]
 * Samuel ruling 2026-11-18: top-accelerator backing qualifies a startup, and the batch year stands in for a
 * missing founding year. This records both from evidence already in the repo — never from memory:
 *   · found_via pages: YC company pages ("… (batch Winter 2025)"), a16z speedrun and South Park Commons
 *     company pages, Techstars and Antler portfolio pages
 *   · the YC directory rows in data/_staging/discovery/accelerators.json (batch per company), matched by
 *     website domain only (name-only matches are too loose to count)
 * Each program is added once with that page as its source. When `founded` is missing, the YC batch year is
 * written as `founded` with `founded_basis: accelerator_batch` and the program page as its source; a
 * directly sourced founding year is never touched. Edits are minimal (yaml Document insertions only).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isMap, isSeq, parseDocument, type Document, type YAMLMap, type YAMLSeq } from "yaml";
import { loadStore } from "../src/data/store";
import { get, host, insertKey, sourceKey } from "./lib/doc";
import { dataPath, today, writeInvestor } from "./lib/yaml";

const dry = process.argv.includes("--dry");
const now = today();
const { store } = loadStore();

type Evidence = { program: string; batch?: string; year?: number; url: string; title: string; publisher: string; confidence: "high" | "medium" };
const SEASON: Record<string, string> = { Winter: "W", Spring: "X", Summer: "S", Fall: "F" };
const batchOf = (label: string) => {
  const m = label.match(/batch (Winter|Spring|Summer|Fall) (\d{4})/i);
  if (!m) return null;
  const season = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
  return { batch: `${SEASON[season]}${m[2].slice(2)}`, year: Number(m[2]) };
};

function fromFoundVia(via: { label: string; url: string }[]): Evidence[] {
  const out: Evidence[] = [];
  for (const v of via) {
    if (/ycombinator\.com\/companies\/[^/]+/.test(v.url)) {
      const b = batchOf(v.label);
      out.push({ program: "y-combinator", ...(b ?? {}), url: v.url, title: v.label, publisher: "Y Combinator", confidence: "high" });
    } else if (/speedrun\.a16z\.com\/companies\/[^/]+/.test(v.url)) out.push({ program: "a16z-speedrun", url: v.url, title: v.label, publisher: "a16z speedrun", confidence: "high" });
    else if (/southparkcommons\.com\/companies\/[^/]+/.test(v.url)) out.push({ program: "south-park-commons", url: v.url, title: v.label, publisher: "South Park Commons", confidence: "high" });
    else if (/techstars\.com\/portfolio/.test(v.url)) out.push({ program: "techstars", url: v.url, title: v.label, publisher: "Techstars", confidence: "medium" });
    else if (/antler\.co\/portfolio/.test(v.url)) out.push({ program: "antler", url: v.url, title: v.label, publisher: "Antler", confidence: "medium" });
  }
  return out;
}

// YC directory rows from discovery, by website domain
const ycByDomain = new Map<string, Evidence>();
const accPath = dataPath("_staging", "discovery", "accelerators.json");
if (existsSync(accPath)) {
  for (const e of JSON.parse(readFileSync(accPath, "utf8")) as { name: string; website?: string; found_via: { source: string; url: string }[] }[]) {
    const ev = fromFoundVia(e.found_via.map((v) => ({ label: v.source, url: v.url }))).find((x) => x.program === "y-combinator" && x.year);
    if (!ev) continue;
    if (e.website) ycByDomain.set(host(e.website), ev);
  }
}

// Program investor files that may not exist yet; first-seen source = the program page that named the company
const NEW_PROGRAMS: Record<string, { name: string; website: string }> = {
  "a16z-speedrun": { name: "a16z speedrun", website: "https://speedrun.a16z.com" },
  techstars: { name: "Techstars", website: "https://www.techstars.com" },
};
const investorIds = new Set(store.investors.map((i) => i.id));

const stats = { files: 0, programs: 0, founded: 0, skipped: [] as string[], byProgram: {} as Record<string, number> };
const touched = new Map<string, Document>();

for (const s of store.startups) {
  const evidence = fromFoundVia(s.found_via ?? []);
  const yc = s.links.website ? ycByDomain.get(host(s.links.website)) : undefined;
  if (yc && !evidence.some((e) => e.program === "y-combinator" && e.year)) evidence.push(yc);
  if (!evidence.length) continue;

  const path = dataPath("startups", `${s.id}.yaml`);
  const text = readFileSync(path, "utf8");
  const d = parseDocument(text);
  if (d.toString({ lineWidth: 0, minContentWidth: 0 }) !== text) {
    stats.skipped.push(s.id);
    continue;
  }
  const root = d.contents as YAMLMap;
  let changed = false;

  let programs = get(root, "programs") as YAMLSeq | undefined;
  const have = new Set(s.programs.map((p) => p.program));
  for (const e of evidence) {
    if (have.has(e.program)) continue;
    if (!investorIds.has(e.program) && NEW_PROGRAMS[e.program] && !dry) {
      const p = NEW_PROGRAMS[e.program];
      writeInvestor({ id: e.program, name: p.name, type: "accelerator", links: { website: p.website }, source: "first-seen", confidence: "high", sources: { "first-seen": { url: e.url, title: e.title, publisher: e.publisher, kind: "database", retrieved: now } } });
      investorIds.add(e.program);
    }
    if (!investorIds.has(e.program)) continue;
    if (!isSeq(programs)) {
      insertKey(d, root, "programs", []);
      programs = get(root, "programs") as YAMLSeq;
    }
    programs.flow = false;
    const key = sourceKey(d, { source_url: e.url, source_title: e.title, publisher: e.publisher, source_kind: "database", retrieved: now, confidence: e.confidence });
    programs.items.push(d.createNode(Object.fromEntries(Object.entries({ program: e.program, batch: e.batch, year: e.year, source: key, confidence: e.confidence }).filter(([, v]) => v !== undefined))));
    have.add(e.program);
    stats.programs++;
    stats.byProgram[e.program] = (stats.byProgram[e.program] ?? 0) + 1;
    changed = true;
  }

  // Founding year from the YC batch, only when no founding year is recorded
  const ycYear = evidence.find((e) => e.program === "y-combinator" && e.year);
  if (s.founded === undefined && ycYear) {
    const key = sourceKey(d, { source_url: ycYear.url, source_title: ycYear.title, publisher: ycYear.publisher, source_kind: "database", retrieved: now, confidence: "high" });
    insertKey(d, root, "founded", ycYear.year);
    insertKey(d, root, "founded_basis", "accelerator_batch");
    let fs = get(root, "field_sources") as YAMLMap | undefined;
    if (!isMap(fs)) {
      insertKey(d, root, "field_sources", {});
      fs = get(root, "field_sources") as YAMLMap;
    }
    fs.set("founded", key);
    stats.founded++;
    changed = true;
  }
  if (changed) touched.set(path, d);
}

if (!dry) for (const [path, d] of touched) writeFileSync(path, d.toString({ lineWidth: 0, minContentWidth: 0 }));
stats.files = touched.size;
console.log(`${dry ? "[dry] " : ""}files ${stats.files}; programs added ${stats.programs} (${Object.entries(stats.byProgram).map(([k, v]) => `${k} ${v}`).join(", ")}); founded from batch ${stats.founded}; skipped non-canonical ${stats.skipped.length}`);
