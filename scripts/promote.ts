/**
 * npm run data:promote [-- --dry]
 * Runs the promotion rules (scripts/lib/promote.ts) over every discovered startup: those that pass become
 * tracked; the rest keep "not promoted: <rule>" in their review list. Minimal edits only.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseDocument } from "yaml";
import { loadStore } from "../src/data/store";
import { promoteDoc, recheckTracked } from "./lib/promote";
import { dataPath } from "./lib/yaml";

const dry = process.argv.includes("--dry");
const { store } = loadStore();
const investorsById = new Map(store.investors.map((i) => [i.id, i]));
const byCategory: Record<string, { promoted: number; held: number }> = {};
const reasons: Record<string, number> = {};
let skipped = 0;

// Tracked entries that new facts now disqualify go back to discovered first.
const demoted: string[] = [];
for (const s of store.startups.filter((x) => x.tier === "tracked")) {
  const path = dataPath("startups", `${s.id}.yaml`);
  const text = readFileSync(path, "utf8");
  const d = parseDocument(text);
  if (d.toString({ lineWidth: 0, minContentWidth: 0 }) !== text) continue;
  const t = recheckTracked(d, investorsById);
  if (t.result !== "demoted") continue;
  demoted.push(`${s.id} (${t.unmet.join("; ")})`);
  if (!dry) writeFileSync(path, d.toString({ lineWidth: 0, minContentWidth: 0 }));
}
console.log(`${dry ? "[dry] " : ""}demoted ${demoted.length}${demoted.length ? `: ${demoted.join(", ")}` : ""}`);

for (const s of store.startups.filter((x) => x.tier === "discovered")) {
  const path = dataPath("startups", `${s.id}.yaml`);
  const text = readFileSync(path, "utf8");
  const d = parseDocument(text);
  if (d.toString({ lineWidth: 0, minContentWidth: 0 }) !== text) {
    skipped++;
    continue;
  }
  const r = promoteDoc(d, investorsById);
  const c = (byCategory[s.category] ??= { promoted: 0, held: 0 });
  if (r.result === "promoted") c.promoted++;
  if (r.result === "held") {
    c.held++;
    for (const u of r.unmet) reasons[u.replace(/\(founded \d+\)/, "").replace(/\(.*\)/, "").trim()] = (reasons[u.replace(/\(founded \d+\)/, "").replace(/\(.*\)/, "").trim()] ?? 0) + 1;
  }
  const out = d.toString({ lineWidth: 0, minContentWidth: 0 });
  if (!dry && out !== text) writeFileSync(path, out);
}

const total = Object.values(byCategory).reduce((a, c) => ({ promoted: a.promoted + c.promoted, held: a.held + c.held }), { promoted: 0, held: 0 });
console.log(`${dry ? "[dry] " : ""}promoted ${total.promoted}, still discovered ${total.held}, skipped non-canonical ${skipped}`);
console.log(Object.entries(byCategory).sort((a, b) => b[1].promoted - a[1].promoted).map(([k, v]) => `${k} ${v.promoted}/${v.promoted + v.held}`).join(", "));
console.log(`why not: ${Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", ")}`);
