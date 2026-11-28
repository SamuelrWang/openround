/**
 * npx tsx scripts/news-check/batch.ts
 * Splits every collected news headline into batches for the relevance check: data/_staging/news-check/batches/bNNN.json,
 * ~700 headlines each, a company never split across batches. Each company carries what an agent needs to tell
 * it apart from namesakes: one-liner, website, category, tags, founders. Results go to .../results/bNNN.json
 * (cleared here: re-batching means re-checking every batch before apply.ts).
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadStore } from "../../src/data/store";
import { host } from "../lib/doc";

const DIR = join("data", "_staging", "news-check");
const PER = 700;
const { store } = loadStore();
const cats = new Map(store.categories.map((c) => [c.id, c.name]));
const people = new Map(store.people.map((p) => [p.id, p.name]));
const startups = new Map(store.startups.map((s) => [s.id, s]));

type Company = { id: string; name: string; one_liner: string; website: string; category: string; tags: string[]; founders: string[]; items: { id: string; headline: string; outlet: string }[] };
const companies: Company[] = [];
for (const n of store.news) {
  const s = startups.get(n.startup);
  if (!s || !n.items.length) continue;
  companies.push({
    id: s.id,
    name: s.name,
    one_liner: s.one_liner ?? "",
    website: host(s.links?.website),
    category: cats.get(s.category) ?? s.category,
    tags: s.tags ?? [],
    founders: (s.people ?? []).filter((p) => p.founder).map((p) => people.get(p.person) ?? p.person),
    items: n.items.map((i) => ({ id: i.id, headline: i.headline, outlet: i.outlet ?? "" })),
  });
}
companies.sort((a, b) => a.id.localeCompare(b.id));

// Batch numbers shift when news is added, so old verdicts would pair with the wrong companies: re-batching clears them.
rmSync(join(DIR, "batches"), { recursive: true, force: true });
rmSync(join(DIR, "results"), { recursive: true, force: true });
mkdirSync(join(DIR, "batches"), { recursive: true });
mkdirSync(join(DIR, "results"), { recursive: true });
let batch: Company[] = [];
let size = 0;
let n = 0;
const flush = () => {
  if (!batch.length) return;
  writeFileSync(join(DIR, "batches", `b${String(n).padStart(3, "0")}.json`), JSON.stringify({ batch: `b${String(n).padStart(3, "0")}`, headlines: size, companies: batch }, null, 1));
  n++;
  batch = [];
  size = 0;
};
for (const c of companies) {
  if (size && size + c.items.length > PER) flush();
  batch.push(c);
  size += c.items.length;
}
flush();
console.log(`${companies.length} companies, ${companies.reduce((a, c) => a + c.items.length, 0)} headlines → ${n} batches in ${DIR}/batches`);
