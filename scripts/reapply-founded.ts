/**
 * npx tsx scripts/reapply-founded.ts [--dry]
 * One-off for runs merged before the founded rule (Samuel ruling 2026-11-18): a direct founding year that was
 * logged as a conflict against a batch-derived year replaces it. Reads each run's conflicts.md, takes the full
 * provenance from that run's staging JSON, and applies replaceBatchFounded. Then re-runs promotion on the
 * changed discovered files.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseDocument, type YAMLMap } from "yaml";
import { loadStore } from "../src/data/store";
import { replaceBatchFounded, type Prov } from "./lib/doc";
import { promoteDoc } from "./lib/promote";
import { dataPath } from "./lib/yaml";

const dry = process.argv.includes("--dry");
const { store } = loadStore();
const investorsById = new Map(store.investors.map((i) => [i.id, i]));
const staging = dataPath("_staging");
const changed: string[] = [];
const promoted: string[] = [];
const pre2016: string[] = [];
const done = new Set<string>();

for (const run of readdirSync(staging).sort().reverse()) {
  const cpath = join(staging, run, "conflicts.md");
  if (!existsSync(cpath)) continue;
  const facts = new Map<string, Prov & { value: number }>();
  for (const f of readdirSync(join(staging, run)).filter((x) => x.endsWith(".json"))) {
    let j: { startups?: { id: string; fields?: { founded?: Prov & { value: number } } }[] };
    try { j = JSON.parse(readFileSync(join(staging, run, f), "utf8")); } catch { continue; }
    for (const s of j.startups ?? []) if (s.fields?.founded) facts.set(`${s.id}|${s.fields.founded.value}|${s.fields.founded.source_url}`, s.fields.founded);
  }
  for (const m of readFileSync(cpath, "utf8").matchAll(/^- \*\*([a-z0-9-]+)\.founded\*\*: file has (\d{4}), run found (\d{4}) \((\S+)\)$/gm)) {
    const [, id, , y, url] = m;
    if (done.has(id)) continue;
    const fact = facts.get(`${id}|${y}|${url}`);
    const path = dataPath("startups", `${id}.yaml`);
    if (!fact || !existsSync(path)) continue;
    const text = readFileSync(path, "utf8");
    const d = parseDocument(text);
    if (!replaceBatchFounded(d, d.contents as YAMLMap, Number(y), fact)) continue;
    done.add(id);
    changed.push(`${id} ${y}`);
    if (Number(y) < 2016) pre2016.push(id);
    if ((d.contents as YAMLMap).get("tier") === "discovered" && promoteDoc(d, investorsById).result === "promoted") promoted.push(id);
    if (!dry) writeFileSync(path, d.toString({ lineWidth: 0, minContentWidth: 0 }));
  }
}
console.log(`${dry ? "[dry] " : ""}changed ${changed.length}: ${changed.join(", ")}`);
console.log(`now promoted ${promoted.length}: ${promoted.join(", ")}; pre-2016 now ${pre2016.length}: ${pre2016.join(", ")}`);
