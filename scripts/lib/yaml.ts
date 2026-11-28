/** Writes data/ YAML with stable key order, block lists (one item per line) and no line folding, so diffs stay small. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { parse, stringify } from "yaml";
import { STARTUP_KEY_ORDER } from "../../src/data/files";
import { DATA_DIR } from "../../src/data/store";

export const today = () => new Date().toISOString().slice(0, 10);

function ordered<T extends Record<string, unknown>>(doc: T, order: string[]): T {
  const out: Record<string, unknown> = {};
  for (const k of order) if (doc[k] !== undefined && !(Array.isArray(doc[k]) && (doc[k] as unknown[]).length === 0 && !["roles", "items"].includes(k)) && !(k === "links" && doc[k] && typeof doc[k] === "object" && !Object.keys(doc[k] as object).length)) out[k] = doc[k];
  for (const k of Object.keys(doc)) if (!(k in out) && doc[k] !== undefined && !order.includes(k)) out[k] = doc[k];
  return out as T;
}

function write(path: string, doc: unknown, schema: string) {
  mkdirSync(dirname(path), { recursive: true });
  const rel = relative(dirname(path), join(process.cwd(), "schemas", schema));
  const body = stringify(doc, { lineWidth: 0, minContentWidth: 0, indent: 2, indentSeq: true, singleQuote: false });
  writeFileSync(path, `# yaml-language-server: $schema=${rel}\n${body}`);
}

export const dataPath = (...p: string[]) => join(process.cwd(), DATA_DIR, ...p);

/** Startup ids in data/core.yaml (npm run data:core), read as strings so ids like "01" stay intact. */
export function readCoreIds() {
  const { categories } = parse(readFileSync(dataPath("core.yaml"), "utf8"), { schema: "failsafe" }) as { categories: Record<string, string[]> };
  return new Set(Object.values(categories).flat());
}

export function writeStartup(doc: Record<string, unknown> & { id: string }) {
  write(dataPath("startups", `${doc.id}.yaml`), ordered(doc, STARTUP_KEY_ORDER), "startup.schema.json");
}
export function writeInvestor(doc: Record<string, unknown> & { id: string }) {
  write(dataPath("investors", `${doc.id}.yaml`), ordered(doc, ["id", "name", "type", "hq", "founded", "aum_usd_m", "logo", "links", "source", "confidence", "thesis", "funds", "program", "batches", "portfolio_url", "reputation_tier", "tier_reason", "tier_source", "press", "sources"]), "investor.schema.json");
}
export function writePerson(doc: Record<string, unknown> & { id: string }) {
  write(dataPath("people", `${doc.id}.yaml`), ordered(doc, ["id", "name", "headline", "location", "links", "source", "confidence", "field_sources", "experience", "education", "affiliations", "media", "sources"]), "person.schema.json");
}
export function writeCategories(list: unknown[]) {
  write(dataPath("categories.yaml"), list, "categories.schema.json");
}
export function writeRoles(doc: { startup: string } & Record<string, unknown>) {
  write(dataPath("roles", `${doc.startup}.yaml`), ordered(doc, ["startup", "board", "checked", "roles"]), "roles.schema.json");
}
export function writeNews(doc: { startup: string } & Record<string, unknown>) {
  write(dataPath("news", `${doc.startup}.yaml`), ordered(doc, ["startup", "checked", "items"]), "news.schema.json");
}
export function writeLeads(doc: { startup: string } & Record<string, unknown>) {
  write(dataPath("leads", `${doc.startup}.yaml`), ordered(doc, ["startup", "items"]), "leads.schema.json");
}

/** Remove undefined and empty-string fields so files stay terse. */
export function clean<T>(v: T): T {
  if (Array.isArray(v)) return v.map(clean) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== "").map(([k, x]) => [k, clean(x)])) as T;
  return v;
}
