/** npm run data:schemas — writes schemas/*.schema.json from src/data/files.ts for editor autocomplete and validation. */
import { mkdirSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { StagingFile } from "../src/data/staging";
import { ArchivedInvestorFile, ArchivedPersonFile, ArchivedStartupFile, CandidatesFile, CategoriesFile, InvestorFile, LeadsFile, NewsFile, PersonFile, RolesFile, StartupFile } from "../src/data/files";

const out: [string, z.ZodType][] = [
  ["startup", StartupFile],
  ["investor", InvestorFile],
  ["person", PersonFile],
  ["categories", CategoriesFile],
  ["roles", RolesFile],
  ["news", NewsFile],
  ["leads", LeadsFile],
  ["candidates", CandidatesFile],
  ["staging", StagingFile],
  ["archived-startup", ArchivedStartupFile],
  ["archived-person", ArchivedPersonFile],
  ["archived-investor", ArchivedInvestorFile],
];
mkdirSync("schemas", { recursive: true });
for (const [name, schema] of out) {
  writeFileSync(`schemas/${name}.schema.json`, `${JSON.stringify(z.toJSONSchema(schema, { io: "input" }), null, 2)}\n`);
}
console.log(`Wrote ${out.length} schemas to schemas/`);
