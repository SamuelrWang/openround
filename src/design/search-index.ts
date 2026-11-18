/**
 * Wire format for /search-index.json: one array per entry instead of an object, and the path derived from
 * the type, so ten thousand entries stay small. `encodeIndex` runs on the server, `decodeIndex` in the browser.
 *   [type, slug, title, sub, terms?, hue?, logo?]   type: s startup · c category · i investor · p person
 */
import type { SearchEntry } from "./search";

type Row = [string, string, string, string, string?, string?, string?];
const TYPES = { startup: "s", category: "c", investor: "i", person: "p" } as const;
const PATHS: Record<string, [SearchEntry["type"], string]> = { s: ["startup", "/s/"], c: ["category", "/c/"], i: ["investor", "/investors/"], p: ["person", "/people/"] };

export function encodeIndex(entries: SearchEntry[]): { v: 1; rows: Row[] } {
  return {
    v: 1,
    rows: entries.map((e) => {
      const t = TYPES[e.type];
      const slug = e.href.slice(PATHS[t][1].length);
      const row: Row = [t, slug, e.title, e.sub, e.terms ?? "", e.hue ?? "", e.logo ?? ""];
      while (row.length > 4 && !row[row.length - 1]) row.pop();
      return row;
    }),
  };
}

export function decodeIndex(data: { v: 1; rows: Row[] } | SearchEntry[]): SearchEntry[] {
  if (Array.isArray(data)) return data;
  return data.rows.map(([t, slug, title, sub, terms, hue, logo]) => ({
    type: PATHS[t][0],
    href: `${PATHS[t][1]}${slug}`,
    title,
    sub,
    terms: terms || `${title} ${sub}`.toLowerCase(),
    hue: (hue || undefined) as SearchEntry["hue"],
    logo: logo || undefined,
  }));
}
