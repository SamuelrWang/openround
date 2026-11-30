/** Minimal-diff YAML editing helpers shared by data:merge, data:promote and data:programs. */
import { isMap, isSeq, type Document, type YAMLMap, type YAMLSeq } from "yaml";
import { STARTUP_KEY_ORDER } from "../../src/data/files";

export type Prov = { source_url: string; source_title?: string; publisher?: string; source_kind?: string; published?: string; retrieved: string; confidence: "high" | "medium" | "low"; quote?: string };

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Insert a key into a map at its schema position, leaving every other key untouched. */
export function insertKey(d: Document, map: YAMLMap, key: string, value: unknown, order: string[] = STARTUP_KEY_ORDER) {
  const pair = d.createPair(key, value);
  const at = order.indexOf(key);
  const idx = at < 0 ? -1 : map.items.findIndex((p) => order.indexOf(String((p.key as { value?: unknown })?.value ?? p.key)) > at);
  if (idx < 0) map.items.push(pair);
  else map.items.splice(idx, 0, pair);
}
export const get = (m: YAMLMap, k: string): unknown => m.get(k, true);
export const plain = (v: unknown) => (v && typeof v === "object" && "toJSON" in (v as object) ? (v as { toJSON(): unknown }).toJSON() : v);

export const slug = (s: string) => s.toLowerCase().replace(/ß/g, "ss").replace(/[øØ]/g, "o").replace(/[æÆ]/g, "ae").replace(/[łŁ]/g, "l").replace(/[đĐ]/g, "d").normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
export const normName = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/\b(inc|llc|lp|ltd|the)\b\.?/g, "").replace(/[^a-z0-9]/g, "");
export const host = (u?: string) => {
  try {
    return u ? new URL(u).host.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
};

/** A source on the file's own website (or a subdomain of it) is the company's; anything else is press. */
function guessKind(root: YAMLMap, url: string) {
  const links = get(root, "links");
  const site = host(isMap(links) ? String(plain(get(links, "website")) ?? "") : "");
  const h = host(url);
  return site && (h === site || h.endsWith(`.${site}`)) ? "company" : "press";
}

/** Source key for a fact inside one file's `sources:` map; reuses the key when the URL is already there. */
export function sourceKey(d: Document, p: Prov) {
  const root = d.contents as YAMLMap;
  let map = get(root, "sources") as YAMLMap | undefined;
  if (!isMap(map)) {
    insertKey(d, root, "sources", {}, [...STARTUP_KEY_ORDER, "sources"]);
    map = get(root, "sources") as YAMLMap;
  }
  for (const pair of map.items) {
    const v = plain(pair.value) as { url?: string };
    if (v?.url === p.source_url) return String((pair.key as { value?: unknown })?.value ?? pair.key);
  }
  const base = slug(`${p.publisher || host(p.source_url) || "source"}${p.published ? `-${p.published.slice(0, 7)}` : ""}`) || "source";
  const keys = new Set(map.items.map((x) => String((x.key as { value?: unknown })?.value ?? x.key)));
  let k = base;
  for (let n = 2; keys.has(k); n++) k = `${base}-${n}`;
  map.items.push(d.createPair(k, Object.fromEntries(Object.entries({ url: p.source_url, title: p.source_title || p.source_url, publisher: p.publisher, kind: p.source_kind ?? guessKind(root, p.source_url), published: p.published, retrieved: p.retrieved }).filter(([, v]) => v !== undefined))));
  return k;
}


/** Samuel ruling 2026-11-18: a directly sourced founding year beats one derived from an accelerator batch.
 *  When the file's `founded` is batch-derived, replace it with the direct year and its source (the batch stays
 *  under `programs`). Returns true when it applied (no conflict to log). */
export function replaceBatchFounded(d: Document, root: YAMLMap, year: number, p: Prov) {
  if (plain(get(root, "founded_basis")) !== "accelerator_batch") return false;
  root.set("founded", year);
  root.delete("founded_basis");
  let fs = get(root, "field_sources") as YAMLMap | undefined;
  if (!isMap(fs)) {
    insertKey(d, root, "field_sources", {});
    fs = get(root, "field_sources") as YAMLMap;
  }
  fs.set("founded", sourceKey(d, p));
  return true;
}

/** Appends lines to a file's review list (no duplicates). */
export function addReview(d: Document, root: YAMLMap, lines: Iterable<string>, order: string[] = STARTUP_KEY_ORDER) {
  const list = [...lines];
  if (!list.length) return;
  let review = get(root, "review") as YAMLSeq | undefined;
  if (!isSeq(review)) {
    insertKey(d, root, "review", [], order);
    review = get(root, "review") as YAMLSeq;
  }
  if (!review.items.length) review.flow = false;
  const have = new Set(review.items.map((it) => String(plain(it))));
  for (const t of list) if (!have.has(t)) review.items.push(d.createNode(t));
}

/** Every `notes: [{text, source_url}]` inside a staged value, as review lines. */
export function collectNotes(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => collectNotes(x, out));
  else if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      if (k === "notes" && Array.isArray(x)) for (const n of x as { text: string; source_url?: string }[]) out.add(`note: ${n.text}${n.source_url ? ` (${n.source_url})` : ""}`);
      else collectNotes(x, out);
    }
  return out;
}

/** Round dates match at the coarser precision, up to the month: "2021" matches "2021-03-10", "2021-03-02" matches "2021-03-20". */
export function sameRoundDate(a: string, b: string) {
  const n = Math.min(7, a.length, b.length);
  return a === b || a.slice(0, n) === b.slice(0, n);
}
