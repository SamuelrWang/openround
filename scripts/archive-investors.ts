/**
 * npm run data:archive-investors [--dry]
 * Samuel 2026-12-02: investors that back no live startup leave the site. An investor stays when any live file in
 * data/ names its id (round leads / participants, programs, people, other investors, roles, news, leads) or a
 * redirect points at it; otherwise it moves to data/archive/investors (logo to public/logos/archive) with the
 * reason. Restore with npm run data:unarchive <id>. Idempotent.
 */
import { readdirSync, readFileSync } from "node:fs";
import { parse } from "yaml";
import { archiveInvestor } from "./lib/archive";
import { dataPath } from "./lib/yaml";

const dry = process.argv.includes("--dry");
const yamls = (dir: string) => {
  try {
    return readdirSync(dataPath(dir)).filter((f) => f.endsWith(".yaml")).map((f) => ({ id: f.slice(0, -5), path: dataPath(dir, f) }));
  } catch {
    return [];
  }
};

const investors = new Set(yamls("investors").map((f) => f.id));
const used = new Set<string>();
const walk = (v: unknown, self: string) => {
  if (typeof v === "string") {
    if (v !== self && investors.has(v)) used.add(v);
  } else if (Array.isArray(v)) v.forEach((x) => walk(x, self));
  else if (v && typeof v === "object") for (const x of Object.values(v)) walk(x, self);
};
for (const dir of ["startups", "people", "investors", "roles", "news", "leads"]) for (const f of yamls(dir)) walk(parse(readFileSync(f.path, "utf8")), f.id);
for (const v of Object.values((parse(readFileSync(dataPath("redirects.yaml"), "utf8")) ?? {}) as Record<string, unknown>)) walk(v, "");

const archive = [...investors].filter((id) => !used.has(id)).sort();
const today = new Date().toISOString().slice(0, 10);
if (!dry) for (const id of archive) archiveInvestor(id, "backs no live startup (no round, program or other live file names it)", today);
console.log(`${investors.size} investors, ${used.size} referenced, ${archive.length} ${dry ? "would move" : "moved"} to data/archive/investors`);
