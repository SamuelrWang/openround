/**
 * npm run collect:yc                         match startups to the YC directory by website domain: adds the program and a team-size reading
 * npm run collect:yc -- --import <yc slug> --category <category id>
 *                                             start data/startups/<slug>.yaml from the YC directory, to finish by hand
 * Data: the community-maintained YC directory export at yc-oss.github.io (public JSON).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isSeq, parseDocument, type Document, type YAMLMap, type YAMLSeq } from "yaml";
import type { StartupDoc } from "../../src/data/files";
import { loadStore } from "../../src/data/store";
import { get, insertKey, plain, sourceKey } from "../lib/doc";
import { arg, getJson } from "../lib/http";
import { clean, dataPath, today, writeInvestor, writeStartup } from "../lib/yaml";

interface YC {
  name: string;
  slug: string;
  website: string;
  one_liner: string;
  long_description: string;
  batch: string;
  team_size: number | null;
  all_locations: string;
  launched_at: number;
}

const host = (u?: string) => {
  try {
    return u ? new URL(u).host.replace(/^www\./, "").toLowerCase() : "";
  } catch {
    return "";
  }
};
const OUT = { lineWidth: 0, minContentWidth: 0 };
/** "Summer 2020" → S20 */
function batchCode(b: string) {
  const [season, year] = b.split(" ");
  const s = ({ Winter: "W", Spring: "X", Summer: "S", Fall: "F" } as Record<string, string>)[season] ?? season?.[0] ?? "";
  return { code: `${s}${year?.slice(2) ?? ""}`, year: Number(year) || undefined };
}

const all = await getJson<YC[]>("https://yc-oss.github.io/api/companies/all.json");
if (!all) throw new Error("YC directory unavailable");
const { store, errors } = loadStore();
if (errors.length) throw new Error("data/ has errors; run npm run data:check first");
const now = today();
const pageOf = (c: YC) => `https://www.ycombinator.com/companies/${c.slug}`;

function ensureYC(c: YC) {
  if (existsSync(dataPath("investors", "y-combinator.yaml"))) return;
  writeInvestor({ id: "y-combinator", name: "Y Combinator", type: "accelerator", links: { website: "https://www.ycombinator.com" }, source: "yc", confidence: "high", sources: { yc: { url: pageOf(c), title: `${c.name} — Y Combinator company page`, publisher: "Y Combinator", kind: "database", retrieved: now } } });
}

function apply(doc: StartupDoc, c: YC) {
  const key = Object.entries(doc.sources).find(([, v]) => v.url === pageOf(c))?.[0] ?? "yc";
  doc.sources[key] = { ...doc.sources[key], url: pageOf(c), title: `${c.name} — Y Combinator company page`, publisher: "Y Combinator", kind: "database", retrieved: now };
  const { code, year } = batchCode(c.batch);
  if (!doc.programs.some((p) => p.program === "y-combinator")) doc.programs.push(clean({ program: "y-combinator", batch: code, year, source: key, confidence: "high" as const }));
  if (c.team_size) {
    doc.headcount = doc.headcount.filter((h) => !(h.date === now && h.source === key));
    doc.headcount.push({ date: now, count: c.team_size, source: key, confidence: "medium" });
    doc.headcount.sort((a, b) => a.date.localeCompare(b.date));
  }
}

/** The same additions as apply(), as minimal edits to an existing file. True when something changed. */
function applyDoc(d: Document, s: StartupDoc, c: YC) {
  const root = d.contents as YAMLMap;
  const key = sourceKey(d, { source_url: pageOf(c), source_title: `${c.name} — Y Combinator company page`, publisher: "Y Combinator", source_kind: "database", retrieved: now, confidence: "high" });
  let changed = !Object.values(s.sources).some((v) => v.url === pageOf(c));
  const seq = (k: string) => {
    let q = get(root, k) as YAMLSeq | undefined;
    if (!isSeq(q)) {
      insertKey(d, root, k, []);
      q = get(root, k) as YAMLSeq;
    }
    q.flow = false;
    return q;
  };
  if (!s.programs.some((p) => p.program === "y-combinator")) {
    const { code, year } = batchCode(c.batch);
    seq("programs").items.push(d.createNode(clean({ program: "y-combinator", batch: code, year, source: key, confidence: "high" })));
    changed = true;
  }
  if (c.team_size && !s.headcount.some((h) => h.date === now && h.source === key && h.count === c.team_size)) {
    const hc = seq("headcount");
    hc.items = hc.items.filter((n) => {
      const h = plain(n) as { date?: string; source?: string };
      return !(h.date === now && h.source === key);
    });
    const at = hc.items.findIndex((n) => String((plain(n) as { date?: string }).date ?? "") > now);
    const node = d.createNode({ date: now, count: c.team_size, source: key, confidence: "medium" });
    if (at < 0) hc.items.push(node);
    else hc.items.splice(at, 0, node);
    changed = true;
  }
  if (changed) ((get(root, "sources") as YAMLMap).get(key, true) as unknown as YAMLMap).set("retrieved", now);
  return changed;
}

const importSlug = arg("import");
if (importSlug) {
  const category = arg("category");
  const c = all.find((x) => x.slug === importSlug);
  if (!c || !category) throw new Error("Usage: --import <yc slug> --category <category id>");
  if (existsSync(dataPath("startups", `${c.slug}.yaml`))) throw new Error(`data/startups/${c.slug}.yaml already exists`);
  ensureYC(c);
  const doc: StartupDoc = {
    id: c.slug, name: c.name, one_liner: c.one_liner.slice(0, 90), description: c.long_description || c.one_liner, category, tags: [],
    founded: c.launched_at ? new Date(c.launched_at * 1000).getUTCFullYear() : undefined, hq: c.all_locations || undefined, stage: "Seed", status: "active", tier: "tracked",
    links: { website: c.website }, last_verified: now, source: "yc", confidence: "low", people: [], rounds: [], programs: [], headcount: [], press: [], sources: {},
  };
  apply(doc, c);
  writeStartup(clean(doc));
  console.log(`Started data/startups/${c.slug}.yaml. Stage is a placeholder (confidence low); add founders and rounds next.`);
} else {
  const byHost = new Map<string, YC>();
  for (const x of all) {
    const h = host(x.website);
    if (h && !byHost.has(h)) byHost.set(h, x);
  }
  const skipped: string[] = [];
  for (const s of store.startups) {
    const c = byHost.get(host(s.links.website));
    if (!c) continue;
    const path = dataPath("startups", `${s.id}.yaml`);
    const text = readFileSync(path, "utf8");
    const d = parseDocument(text);
    if (d.toString(OUT) !== text) {
      skipped.push(s.id);
      continue;
    }
    ensureYC(c);
    if (applyDoc(d, s, c)) writeFileSync(path, d.toString(OUT));
    console.log(`${s.id}: YC ${c.batch}, team ${c.team_size ?? "?"}`);
  }
  if (skipped.length) console.log(`skipped ${skipped.length} non-canonical files: ${skipped.join(", ")}`);
}
