/**
 * Discovery recall against data/canaries.yaml, Samuel's must-find list. A canary counts as found when
 * a tracked startup or any discovery entry matches it by normalised name or website domain.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import type { Store } from "../../src/data/store";

export interface Canary {
  name: string;
  website?: string;
  why?: string;
  source?: string;
}
export interface DiscoveryEntry {
  name: string;
  website?: string;
  site_check?: string;
  [k: string]: unknown;
}

export const normName = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/\b(inc|llc|ltd|corp|the|ai|labs?)\b\.?/g, "").replace(/[^a-z0-9]/g, "");
export const domain = (u?: string) => {
  try {
    return u ? new URL(u.startsWith("http") ? u : `https://${u}`).host.replace(/^www\./, "").toLowerCase() : "";
  } catch {
    return "";
  }
};

export function readCanaries(root = process.cwd()): Canary[] {
  const p = join(root, "data", "canaries.yaml");
  return existsSync(p) ? ((parse(readFileSync(p, "utf8")) as Canary[] | null) ?? []) : [];
}

/** Every discovery list: data/_staging/discovery/*.json, plus array-shaped files in any staging run. */
export function readDiscovery(root = process.cwd(), runDir?: string): DiscoveryEntry[] {
  const dirs = [join(root, "data", "_staging", "discovery"), ...(runDir ? [runDir] : [])];
  const out: DiscoveryEntry[] = [];
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
      try {
        const raw = JSON.parse(readFileSync(join(dir, f), "utf8"));
        if (Array.isArray(raw)) out.push(...raw.filter((e) => e && typeof e.name === "string"));
        else if (Array.isArray(raw?.candidates)) out.push(...raw.candidates);
      } catch {
        // unreadable file: reported by merge, ignored here
      }
    }
  }
  return out;
}

export function recall(store: Store, discovery: DiscoveryEntry[], canaries: Canary[]) {
  const tracked = store.startups.map((s) => ({ name: normName(s.name), domain: domain(s.links.website) }));
  const found = discovery.map((e) => ({ name: normName(e.name), domain: domain(e.website) }));
  const rows = canaries.map((c) => {
    const n = normName(c.name);
    const d = domain(c.website);
    const hit = (x: { name: string; domain: string }) => (n && x.name === n) || (d && x.domain === d);
    return { canary: c, inData: tracked.some(hit), inDiscovery: found.some(hit) };
  });
  const hits = rows.filter((r) => r.inData || r.inDiscovery).length;
  return { rows, hits, total: rows.length, pct: rows.length ? Math.round((hits / rows.length) * 100) : 100 };
}

export function recallReport(r: ReturnType<typeof recall>) {
  return [
    `Canary recall: ${r.hits}/${r.total} (${r.pct}%)`,
    ...r.rows.map((x) => `  ${x.inData ? "tracked  " : x.inDiscovery ? "discovered" : "MISSING  "} ${x.canary.name}${x.canary.website ? ` (${domain(x.canary.website)})` : ""}`),
  ].join("\n");
}
