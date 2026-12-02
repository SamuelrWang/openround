/**
 * npm run data:unarchive <startup or investor id> [<id>…]
 * Brings an archived startup back to data/startups/ (as discovered, unchanged) with its news / roles / leads,
 * logo and archived people. Use when data:notability reports it now qualifies. Redirects dropped at archive
 * time are not restored (git history has them).
 */
import { existsSync } from "node:fs";
import { unarchiveInvestor, unarchiveStartup } from "./lib/archive";
import { dataPath } from "./lib/yaml";

const ids = process.argv.slice(2).filter((a) => !a.startsWith("-"));
if (!ids.length) {
  console.error("usage: npm run data:unarchive <startup or investor id> [<id>…]");
  process.exit(1);
}
for (const id of ids) {
  if (existsSync(dataPath("archive", "investors", `${id}.yaml`))) {
    console.log(`${id}: ${unarchiveInvestor(id) ? "investor restored" : "investor not restored (live file exists)"}`);
    continue;
  }
  const people = unarchiveStartup(id);
  console.log(`${id}: restored${people.length ? `, people ${people.join(", ")}` : ""}`);
}
