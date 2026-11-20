/**
 * npm run data:snapshot
 * Writes the validated data as one JSON file (.data/store.json, gitignored) for production servers. Parsing the
 * ~55k YAML files takes ~14 s and ~0.5 GB per process; the snapshot loads in ~0.2 s, so every build worker and
 * every serverless cold start reads it instead (src/data/index.ts). Dev never uses it: it reads data/ live.
 * Also writes .data/slugs.json (every slug + redirects) for the proxy. Runs in prebuild after data:check. Never the source of truth: regenerated from data/ on every build.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { formatIssue, loadStore, SNAPSHOT } from "../src/data/store";
import { SLUGS, type Slugs } from "../src/data/slugs";

const { store, errors } = loadStore();
if (errors.length) {
  console.error(errors.slice(0, 20).map(formatIssue).join("\n"));
  throw new Error(`data/ has ${errors.length} errors; run npm run data:check`);
}
mkdirSync(dirname(SNAPSHOT), { recursive: true });
const json = JSON.stringify(store);
writeFileSync(SNAPSHOT, json);
const slugs: Slugs = { c: store.categories.map((c) => c.id), s: store.startups.map((s) => s.id), investors: store.investors.map((i) => i.id), people: store.people.map((p) => p.id), redirects: store.redirects };
writeFileSync(SLUGS, JSON.stringify(slugs));
console.log(`snapshot: ${store.startups.length} startups, ${store.investors.length} investors, ${store.people.length} people → ${SNAPSHOT} (${Math.round(json.length / 1e6)} MB)`);
