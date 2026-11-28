/**
 * npx tsx scripts/news-check/apply.ts [--dry]
 * Applies the relevance check (data/_staging/news-check/results/*.json) to data/news/: keeps only items a
 * check kept. Dropped items and items no batch covered (added after batching) are removed; the collector
 * re-adds coverage with its stricter guard. Log of every removal: data/_staging/news-check/removed.json.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadStore } from "../../src/data/store";
import { writeNews } from "../lib/yaml";

const DIR = join("data", "_staging", "news-check");
const dry = process.argv.includes("--dry");
const keep = new Set<string>();
const judged = new Set<string>();
// Verdicts are per item id; the same article can sit under two companies, so key by company + id via the batch.
for (const f of readdirSync(join(DIR, "results")).filter((x) => x.endsWith(".json"))) {
  if (!existsSync(join(DIR, "batches", f))) {
    console.warn(`skip results/${f}: no batches/${f} (stale verdicts from an older batching)`);
    continue;
  }
  const r = JSON.parse(readFileSync(join(DIR, "results", f), "utf8")) as { keep: string[]; drop: string[] };
  const batch = JSON.parse(readFileSync(join(DIR, "batches", f), "utf8")) as { companies: { id: string; items: { id: string }[] }[] };
  const k = new Set(r.keep);
  const d = new Set(r.drop);
  for (const c of batch.companies)
    for (const i of c.items) {
      const key = `${c.id}:${i.id}`;
      if (k.has(i.id) && !d.has(i.id)) keep.add(key);
      if (k.has(i.id) || d.has(i.id)) judged.add(key);
    }
}
const { store } = loadStore();
const removed: { startup: string; id: string; headline: string; why: "dropped" | "unchecked" }[] = [];
let kept = 0;
let files = 0;
for (const doc of store.news) {
  const before = doc.items.length;
  const items = doc.items.filter((i) => {
    if (keep.has(`${doc.startup}:${i.id}`)) return true;
    removed.push({ startup: doc.startup, id: i.id, headline: i.headline, why: judged.has(`${doc.startup}:${i.id}`) ? "dropped" : "unchecked" });
    return false;
  });
  kept += items.length;
  if (items.length !== before) {
    files++;
    if (!dry) writeNews({ ...doc, items });
  }
}
if (!dry) writeFileSync(join(DIR, "removed.json"), JSON.stringify(removed, null, 1));
console.log(`${dry ? "[dry] " : ""}kept ${kept}, removed ${removed.length} (${removed.filter((r) => r.why === "unchecked").length} unchecked) across ${files} files; ${judged.size} verdicts loaded`);
