/**
 * npm run data:export — runs before every build and dev start. Validates data/, then writes the
 * generated, git-ignored outputs the site serves:
 *   public/data/startups.xlsx      one sheet per entity
 *   public/data/csv/<sheet>.csv    the same tables as CSV
 *   public/data/startups.json      the whole dataset, nested as in the YAML
 *   public/search-index.json       what the search box loads
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { searchIndex } from "../src/data/index";
import { SHEETS } from "../src/data/schema";
import { formatIssue, loadStore } from "../src/data/store";
import { toCsv, toTables } from "../src/data/tables";
import { summary, writeWorkbook } from "./lib/workbook";

const { store, errors } = loadStore();
if (errors.length) {
  errors.forEach((e) => console.error(`error ${formatIssue(e)}`));
  console.error(`${errors.length} errors in data/. Fix them (npm run data:check) before building.`);
  process.exit(1);
}

const out = "public/data";
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/csv`, { recursive: true });

const t = toTables(store);
await writeWorkbook(t, `${out}/startups.xlsx`);
for (const def of SHEETS) writeFileSync(`${out}/csv/${def.name.toLowerCase()}.csv`, toCsv(t[def.name], def.cols.map((c) => c.key)));
writeFileSync(`${out}/startups.json`, `${JSON.stringify({ generated: new Date().toISOString(), license: "CC-BY-4.0", ...store }, null, 2)}\n`);
writeFileSync("public/search-index.json", JSON.stringify(await searchIndex()));

console.log(`Exported ${summary(t)}`);
