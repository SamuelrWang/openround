/**
 * The slugs that exist, for src/proxy.ts in production: a small file (.data/slugs.json, written by
 * npm run data:snapshot) instead of the full data, so the proxy stays light. Unreadable → null, and the proxy
 * lets the request through (the page itself still renders not-found).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const SLUGS = join(process.cwd(), ".data", "slugs.json");
export interface Slugs {
  c: string[];
  s: string[];
  investors: string[];
  people: string[];
  /** Old startup slug → current slug. */
  redirects: Record<string, string>;
}

let cache: { sets: Record<"c" | "s" | "investors" | "people", Set<string>>; redirects: Record<string, string> } | null | undefined;
export function slugIndex() {
  if (cache !== undefined) return cache;
  try {
    const raw = JSON.parse(readFileSync(SLUGS, "utf8")) as Slugs;
    cache = { sets: { c: new Set(raw.c), s: new Set(raw.s), investors: new Set(raw.investors), people: new Set(raw.people) }, redirects: raw.redirects };
  } catch {
    cache = null;
  }
  return cache;
}
