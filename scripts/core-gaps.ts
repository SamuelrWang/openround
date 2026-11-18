/** npm run data:core-gaps [-- <dir>] [--all]: --all = every active startup on the site, grouped by category, not just core. baseline gaps per core startup (description, founders, founded, website, round unless top accelerator, logo). With <dir>, writes batches of 15 needing research (logo-only gaps excluded: collect:logos fills those). */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { parse } from "yaml";
import { loadStore } from "../src/data/store";
import { TOP_ACCELERATORS } from "../src/data/inclusion";
const OUT = process.argv.slice(2).find((a) => !a.startsWith("--"));
const { store } = loadStore();
let core = parse(readFileSync("data/core.yaml", "utf8")).categories as Record<string, string[]>;
if (process.argv.includes("--all")) {
  core = {};
  for (const s of store.startups) if ((s.status ?? "active") === "active") (core[s.category] ??= []).push(s.id);
}
const by = new Map(store.startups.map((s) => [s.id, s]));
const accel = new Set<string>((TOP_ACCELERATORS as any as string[]).map(String));
const gapCount: Record<string, number> = {};
const tiers: Record<string, number> = {};
const lines: string[] = [];
let need = 0;
for (const [cat, ids] of Object.entries(core)) {
  const work: string[] = [];
  for (const id of ids) {
    const s: any = by.get(id);
    tiers[s.tier ?? "tracked"] = (tiers[s.tier ?? "tracked"] ?? 0) + 1;
    const g: string[] = [];
    if (!s.description) g.push("description");
    if (!(s.people ?? []).some((p: any) => p.founder)) g.push("founders");
    if (!s.founded) g.push("founded");
    if (!s.links?.website) g.push("website");
    const viaAccel = (s.programs ?? []).some((p: any) => accel.has(p.program));
    if (!(s.rounds ?? []).length && !viaAccel) g.push("round");
    if (!s.logo) g.push("logo");
    for (const x of g) gapCount[x] = (gapCount[x] ?? 0) + 1;
    if (g.some((x) => x !== "logo")) work.push(id);
  }
  need += work.length;
  lines.push(`${cat} ${ids.length} needwork ${work.length}`);
  if (OUT) {
    mkdirSync(OUT, { recursive: true });
    for (let i = 0; i * 15 < work.length; i++) writeFileSync(`${OUT}/${cat}.k${String(i).padStart(3, "0")}`, work.slice(i * 15, i * 15 + 15).join("\n") + "\n");
  }
}
console.log(lines.join("\n"));
console.log("need", need, "gaps", gapCount, "tiers", tiers);
