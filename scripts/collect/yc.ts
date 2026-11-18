/**
 * npm run collect:yc                         match tracked startups to the YC directory: adds the program and a team-size reading
 * npm run collect:yc -- --import <yc slug> --category <category id>
 *                                             start data/startups/<slug>.yaml from the YC directory, to finish by hand
 * Data: the community-maintained YC directory export at yc-oss.github.io (public JSON).
 */
import { existsSync } from "node:fs";
import type { StartupDoc } from "../../src/data/files";
import { loadStore } from "../../src/data/store";
import { arg, getJson } from "../lib/http";
import { clean, dataPath, today, writeInvestor, writeStartup } from "../lib/yaml";

interface YC {
  name: string;
  slug: string;
  website: string;
  one_liner: string;
  long_description: string;
  batch: string;
  team_size: number | null;
  all_locations: string;
  launched_at: number;
}

const host = (u: string) => {
  try {
    return new URL(u).host.replace(/^www\./, "");
  } catch {
    return "";
  }
};
/** "Summer 2020" → S20 */
function batchCode(b: string) {
  const [season, year] = b.split(" ");
  const s = ({ Winter: "W", Spring: "X", Summer: "S", Fall: "F" } as Record<string, string>)[season] ?? season?.[0] ?? "";
  return { code: `${s}${year?.slice(2) ?? ""}`, year: Number(year) || undefined };
}

const all = await getJson<YC[]>("https://yc-oss.github.io/api/companies/all.json");
if (!all) throw new Error("YC directory unavailable");
const { store, errors } = loadStore();
if (errors.length) throw new Error("data/ has errors; run npm run data:check first");
const now = today();
const pageOf = (c: YC) => `https://www.ycombinator.com/companies/${c.slug}`;

function ensureYC(c: YC) {
  if (existsSync(dataPath("investors", "y-combinator.yaml"))) return;
  writeInvestor({ id: "y-combinator", name: "Y Combinator", type: "accelerator", links: { website: "https://www.ycombinator.com" }, source: "yc", confidence: "high", sources: { yc: { url: pageOf(c), title: `${c.name} — Y Combinator company page`, publisher: "Y Combinator", kind: "database", retrieved: now } } });
}

function apply(doc: StartupDoc, c: YC) {
  const key = Object.entries(doc.sources).find(([, v]) => v.url === pageOf(c))?.[0] ?? "yc";
  doc.sources[key] = { ...doc.sources[key], url: pageOf(c), title: `${c.name} — Y Combinator company page`, publisher: "Y Combinator", kind: "database", retrieved: now };
  const { code, year } = batchCode(c.batch);
  if (!doc.programs.some((p) => p.program === "y-combinator")) doc.programs.push(clean({ program: "y-combinator", batch: code, year, source: key, confidence: "high" as const }));
  if (c.team_size) {
    doc.headcount = doc.headcount.filter((h) => !(h.date === now && h.source === key));
    doc.headcount.push({ date: now, count: c.team_size, source: key, confidence: "medium" });
    doc.headcount.sort((a, b) => a.date.localeCompare(b.date));
  }
}

const importSlug = arg("import");
if (importSlug) {
  const category = arg("category");
  const c = all.find((x) => x.slug === importSlug);
  if (!c || !category) throw new Error("Usage: --import <yc slug> --category <category id>");
  if (existsSync(dataPath("startups", `${c.slug}.yaml`))) throw new Error(`data/startups/${c.slug}.yaml already exists`);
  ensureYC(c);
  const doc: StartupDoc = {
    id: c.slug, name: c.name, one_liner: c.one_liner.slice(0, 90), description: c.long_description || c.one_liner, category, tags: [],
    founded: c.launched_at ? new Date(c.launched_at * 1000).getUTCFullYear() : undefined, hq: c.all_locations || undefined, stage: "Seed", status: "active", tier: "tracked",
    links: { website: c.website }, last_verified: now, source: "yc", confidence: "low", people: [], rounds: [], programs: [], headcount: [], press: [], sources: {},
  };
  apply(doc, c);
  writeStartup(clean(doc));
  console.log(`Started data/startups/${c.slug}.yaml. Stage is a placeholder (confidence low); add founders and rounds next.`);
} else {
  for (const s of store.startups) {
    const c = all.find((x) => host(x.website) === host(s.links.website)) ?? all.find((x) => x.name.toLowerCase() === s.name.toLowerCase() && host(x.website));
    if (!c) continue;
    ensureYC(c);
    apply(s, c);
    writeStartup(clean(s));
    console.log(`${s.id}: YC ${c.batch}, team ${c.team_size ?? "?"}`);
  }
}
