/**
 * npm run data:exports
 * Writes the downloads as static files under public/data/ (gitignored): startups.json, startups.xlsx and one
 * CSV per table in public/data/csv/. Served by the CDN at the same URLs the /data page links to. Static files,
 * because some are far bigger than a server response may be (startups.json ~78 MB; Vercel caps prerendered
 * responses at 20 MB and per-request ones at ~4.5 MB). Runs in prebuild (after data:snapshot, which it reads)
 * and before `next dev`. Never the source of truth: regenerated from data/ every time.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dataDate, getStore } from "../src/data/index";
import { SHEETS } from "../src/data/schema";
import { toCsv, toTables } from "../src/data/tables";
import { workbookBuffer } from "../src/data/workbook";

const OUT = join("public", "data");
const store = await getStore();
const date = await dataDate();
const tables = toTables(store);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, "csv"), { recursive: true });
writeFileSync(join(OUT, "startups.json"), JSON.stringify({ generated: date, license: "CC-BY-4.0", ...store }));
writeFileSync(join(OUT, "startups.xlsx"), new Uint8Array(await workbookBuffer(tables, date)));
for (const s of SHEETS) writeFileSync(join(OUT, "csv", `${s.name.toLowerCase()}.csv`), toCsv(tables[s.name], s.cols.map((c) => c.key)));
console.log(`exports: startups.json, startups.xlsx, ${SHEETS.length} CSVs → ${OUT}`);
