/**
 * npm run data:dedupe-firms -- <groups.json> [--dry]
 * Folds duplicate investor files into one. groups.json: [{ "keep": "<id>", "drop": ["<id>", ...], "why": "same website x.com" }].
 * For each group:
 *   · every reference to a dropped id becomes the kept id: startup rounds (leads, investors), startup programs,
 *     people affiliations. A round that now names the firm twice keeps it once (as lead if either was a lead).
 *   · facts the kept file lacks are copied from the dropped file with their sources (profile fields, links, logo,
 *     thesis, pitch, funds, programs, press, best reputation tier); a review line records the merge.
 *   · the dropped file (and its logo, when not reused) is deleted.
 * Minimal edits through yaml Documents (untouched keys stay byte-for-byte). Run `npm run data:check` afterwards.
 */
import { existsSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isMap, isSeq, parseDocument, type Document, type YAMLMap, type YAMLSeq } from "yaml";
import { INVESTOR_KEY_ORDER } from "../src/data/files";
import { addReview, get, insertKey, normName, plain, sourceKey } from "./lib/doc";
import { dataPath } from "./lib/yaml";

type Group = { keep: string; drop: string[]; why: string };
const file = process.argv[2];
if (!file || file.startsWith("--")) throw new Error("Usage: npm run data:dedupe-firms -- <groups.json> [--dry]");
const dry = process.argv.includes("--dry");
const groups = JSON.parse(readFileSync(file, "utf8")) as Group[];

const to = new Map<string, string>();
const problems: string[] = [];
for (const g of groups) {
  if (!existsSync(dataPath("investors", `${g.keep}.yaml`))) problems.push(`keep ${g.keep}: no file`);
  for (const d of g.drop) {
    if (!existsSync(dataPath("investors", `${d}.yaml`))) problems.push(`drop ${d}: no file`);
    if (to.has(d) || d === g.keep) problems.push(`drop ${d}: listed twice or equals keep`);
    to.set(d, g.keep);
  }
}
for (const k of new Set(groups.map((g) => g.keep))) if (to.has(k)) problems.push(`${k} is both kept and dropped`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const open = new Map<string, Document>();
const skipped: string[] = [];
function doc(path: string) {
  if (open.has(path)) return open.get(path)!;
  const text = readFileSync(path, "utf8");
  const d = parseDocument(text);
  if (d.toString({ lineWidth: 0, minContentWidth: 0 }) !== text) {
    skipped.push(path);
    return null;
  }
  open.set(path, d);
  return d;
}
const ids = (s: unknown) => (isSeq(s) ? (s as YAMLSeq).items.map((it) => String(plain(it))) : []);
const refs = (text: string) => [...to.keys()].filter((id) => new RegExp(`(^|[\\s\\[,:-])${id.replace(/[-]/g, "\\-")}($|[\\s\\],])`, "m").test(text));
const has = (text: string) => refs(text).length > 0;
const stats = { startups: 0, people: 0, refs: 0, copied: 0, deleted: 0 };

/* 1. Startups: rounds and programs */
for (const f of readdirSync(dataPath("startups")).filter((x) => x.endsWith(".yaml"))) {
  const path = dataPath("startups", f);
  if (!has(readFileSync(path, "utf8"))) continue;
  const d = doc(path);
  if (!d) continue;
  const root = d.contents as YAMLMap;
  let touched = false;
  const rounds = get(root, "rounds");
  if (isSeq(rounds))
    for (const r of rounds.items as YAMLMap[]) {
      const leads = r.get("leads", true) as unknown as YAMLSeq | undefined;
      const inv = r.get("investors", true) as unknown as YAMLSeq | undefined;
      const before = [...ids(leads), ...ids(inv)];
      if (!before.some((x) => to.has(x))) continue;
      const map = (x: string) => to.get(x) ?? x;
      const L = [...new Set(ids(leads).map(map))];
      const I = [...new Set(ids(inv).map(map))].filter((x) => !L.includes(x));
      for (const [key, seq, list] of [["leads", leads, L], ["investors", inv, I]] as const) {
        if (!isSeq(seq)) continue;
        if (seq.items.length === list.length && seq.items.every((it, n) => String(plain(it)) === list[n])) continue;
        const flow = seq.flow;
        r.set(key, d.createNode(list));
        (r.get(key, true) as unknown as YAMLSeq).flow = flow;
      }
      stats.refs += before.filter((x) => to.has(x)).length;
      touched = true;
    }
  const programs = get(root, "programs");
  if (isSeq(programs)) {
    const seen = new Set<string>();
    for (let n = 0; n < programs.items.length; n++) {
      const p = programs.items[n] as YAMLMap;
      const id = String(plain(p.get("program", true)));
      const nid = to.get(id) ?? id;
      if (nid !== id) {
        p.set("program", nid);
        stats.refs++;
        touched = true;
      }
      if (seen.has(nid)) {
        programs.items.splice(n--, 1);
        touched = true;
      }
      seen.add(nid);
    }
  }
  if (touched) stats.startups++;
  else open.delete(path);
}

/* 2. People: affiliations */
for (const f of readdirSync(dataPath("people")).filter((x) => x.endsWith(".yaml"))) {
  const path = dataPath("people", f);
  if (!has(readFileSync(path, "utf8"))) continue;
  const d = doc(path);
  if (!d) continue;
  const aff = get(d.contents as YAMLMap, "affiliations");
  let touched = false;
  if (isSeq(aff)) {
    const seen = new Set<string>();
    for (let n = 0; n < aff.items.length; n++) {
      const a = aff.items[n] as YAMLMap;
      const id = String(plain(a.get("investor", true)));
      const nid = to.get(id) ?? id;
      if (nid !== id) {
        a.set("investor", nid);
        stats.refs++;
        touched = true;
      }
      if (seen.has(nid)) {
        aff.items.splice(n--, 1);
        touched = true;
      }
      seen.add(nid);
    }
  }
  if (touched) stats.people++;
  else open.delete(path);
}

/* 3. Investors: copy what the kept file lacks, then delete the dropped file */
// A dropped id still named by a file that could not be rewritten (not canonical) is never folded or deleted.
const blocked = new Map<string, string[]>();
for (const path of skipped) for (const id of refs(readFileSync(path, "utf8"))) blocked.set(id, [...(blocked.get(id) ?? []), path]);
const aliases: { name: string; id: string; was: string }[] = [];
const SCALARS = ["one_liner", "description", "hq", "founded", "aum_usd_m", "portfolio_url", "thesis", "pitch"];
const deletions: string[] = [];
const logoMoves: [string, string][] = [];
for (const g of groups) {
  const kd = doc(dataPath("investors", `${g.keep}.yaml`));
  if (!kd) continue;
  const kroot = kd.contents as YAMLMap;
  const notes: string[] = [];
  for (const dropId of g.drop) {
    if (blocked.has(dropId)) continue;
    const dd = doc(dataPath("investors", `${dropId}.yaml`));
    if (!dd) continue;
    const drop = dd.toJSON() as Record<string, unknown> & { sources: Record<string, { url: string; title?: string; publisher?: string; kind?: string; published?: string; retrieved: string }>; field_sources?: Record<string, string>; links?: Record<string, string> };
    /** Copies a source of the dropped file into the kept one; returns the kept file's key. */
    const src = (key: string | undefined, confidence: "high" | "medium" | "low" = "medium") => {
      const s = key ? drop.sources[key] : undefined;
      if (!s) return undefined;
      return sourceKey(kd, { source_url: s.url, source_title: s.title, publisher: s.publisher, source_kind: s.kind, published: s.published, retrieved: s.retrieved, confidence });
    };
    const fieldSources = () => {
      let m = get(kroot, "field_sources") as YAMLMap | undefined;
      if (!isMap(m)) {
        insertKey(kd, kroot, "field_sources", {}, INVESTOR_KEY_ORDER);
        m = get(kroot, "field_sources") as YAMLMap;
      }
      return m;
    };
    const fileSource = String(drop.source);
    for (const k of SCALARS) {
      const v = drop[k];
      if (v === undefined || get(kroot, k) !== undefined) continue;
      if (k === "thesis" || k === "pitch") {
        const o = v as Record<string, unknown> & { source: string };
        insertKey(kd, kroot, k, { ...o, source: src(o.source) ?? o.source }, INVESTOR_KEY_ORDER);
      } else {
        insertKey(kd, kroot, k, v, INVESTOR_KEY_ORDER);
        const sk = src(drop.field_sources?.[k] ?? fileSource);
        if (sk) fieldSources().set(k, sk);
      }
      stats.copied++;
    }
    if ((drop.offices as string[] | undefined)?.length && !ids(get(kroot, "offices")).length) {
      insertKey(kd, kroot, "offices", drop.offices, INVESTOR_KEY_ORDER);
      const sk = src(drop.field_sources?.offices ?? fileSource);
      if (sk) fieldSources().set("offices", sk);
      stats.copied++;
    }
    for (const [k, v] of Object.entries(drop.links ?? {})) {
      let links = get(kroot, "links") as YAMLMap | undefined;
      if (isMap(links) && links.get(k) !== undefined) continue;
      if (!isMap(links)) {
        insertKey(kd, kroot, "links", {}, INVESTOR_KEY_ORDER);
        links = get(kroot, "links") as YAMLMap;
      }
      links.set(k, v);
      const sk = src(drop.field_sources?.[`links.${k}`] ?? fileSource);
      if (sk) fieldSources().set(`links.${k}`, sk);
      stats.copied++;
    }
    const logo = drop.logo as { file: string; source_url: string; retrieved: string } | undefined;
    if (logo && get(kroot, "logo") === undefined) {
      const ext = logo.file.split(".").pop();
      const nfile = `logos/investors/${g.keep}.${ext}`;
      logoMoves.push([logo.file, nfile]);
      insertKey(kd, kroot, "logo", { ...logo, file: nfile }, INVESTOR_KEY_ORDER);
      stats.copied++;
    } else if (logo) deletions.push(join("public", logo.file));
    for (const key of ["funds", "programs", "batches", "press"] as const) {
      const list = (drop[key] as Record<string, unknown>[] | undefined) ?? [];
      if (!list.length) continue;
      let seq = get(kroot, key) as YAMLSeq | undefined;
      const have = new Set(isSeq(seq) ? seq.items.map((it) => normName(String((plain(it) as { name?: string; url?: string }).name ?? (plain(it) as { url?: string }).url))) : []);
      for (const item of list) {
        const name = normName(String(item.name ?? item.url));
        if (have.has(name)) continue;
        if (!isSeq(seq)) {
          insertKey(kd, kroot, key, [], INVESTOR_KEY_ORDER);
          seq = get(kroot, key) as YAMLSeq;
          seq.flow = false;
        }
        seq.items.push(kd.createNode(item.source ? { ...item, source: src(item.source as string) ?? item.source } : item));
        have.add(name);
        stats.copied++;
      }
    }
    const kt = plain(get(kroot, "reputation_tier")) as number | undefined;
    const dt = drop.reputation_tier as number | undefined;
    if (dt && (!kt || dt < kt)) {
      for (const k of ["reputation_tier", "tier_reason"]) if (drop[k] !== undefined) (get(kroot, k) === undefined ? insertKey(kd, kroot, k, drop[k], INVESTOR_KEY_ORDER) : kroot.set(k, drop[k]));
      const ts = src(drop.tier_source as string | undefined);
      if (ts) get(kroot, "tier_source") === undefined ? insertKey(kd, kroot, "tier_source", ts, INVESTOR_KEY_ORDER) : kroot.set("tier_source", ts);
      else if (dt === 1) kroot.delete("tier_source");
    }
    // Keep the dropped file's first-seen source cited (the article that named it), so the history is not lost.
    const fk = src(fileSource);
    if (fk) notes.push(`merged duplicate investors/${dropId}.yaml ("${String(drop.name)}"): ${g.why}; first seen in ${drop.sources[fileSource]?.url}`);
    for (const r of (drop.review as string[] | undefined) ?? []) notes.push(r);
    deletions.push(dataPath("investors", `${dropId}.yaml`));
    open.delete(dataPath("investors", `${dropId}.yaml`));
    aliases.push({ name: String(drop.name), id: g.keep, was: dropId });
    stats.deleted++;
  }
  addReview(kd, kroot, notes, INVESTOR_KEY_ORDER);
}

/* 3b. Folded names → data/investor-aliases.yaml, so a later run naming the old firm resolves to the kept one. */
const aliasPath = dataPath("investor-aliases.yaml");
const aliasDoc = existsSync(aliasPath) ? parseDocument(readFileSync(aliasPath, "utf8")) : parseDocument("aliases: []\n");
let aliasSeq = aliasDoc.get("aliases", true) as YAMLSeq | undefined;
if (!isSeq(aliasSeq)) {
  aliasDoc.set("aliases", aliasDoc.createNode([]));
  aliasSeq = aliasDoc.get("aliases", true) as YAMLSeq;
}
aliasSeq.flow = false;
const haveAlias = new Set(aliasSeq.items.map((it) => normName(String((plain(it) as { name?: string }).name ?? ""))));
let aliasAdded = 0;
for (const a of aliases) {
  if (haveAlias.has(normName(a.name))) continue;
  aliasSeq.items.push(aliasDoc.createNode(a));
  haveAlias.add(normName(a.name));
  aliasAdded++;
}

/* 4. Write */
if (!dry) {
  for (const [path, d] of open) writeFileSync(path, d.toString({ lineWidth: 0, minContentWidth: 0 }));
  for (const [from, nfile] of logoMoves) if (existsSync(join("public", from))) renameSync(join("public", from), join("public", nfile));
  for (const p of deletions) if (existsSync(p)) unlinkSync(p);
  if (aliasAdded) writeFileSync(aliasPath, aliasDoc.toString({ lineWidth: 0, minContentWidth: 0 }));
}
console.log(`${dry ? "DRY RUN: " : ""}${groups.length} groups, ${stats.deleted} files folded, ${stats.refs} references rewritten in ${stats.startups} startups and ${stats.people} people, ${stats.copied} facts copied, ${aliasAdded} aliases added.`);
if (skipped.length) console.log(`Skipped (not canonical, fix by hand):\n${skipped.join("\n")}`);
if (blocked.size) console.log(`Not folded, still referenced by a skipped file (normalise it, then re-run):\n${[...blocked].map(([id, paths]) => `${id}: ${paths.join(", ")}`).join("\n")}`);
