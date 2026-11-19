/**
 * npm run data:merge -- <run-id> [--dry]
 * The single writer from the research pipeline into data/. Reads data/_staging/<run-id>/*.json
 * (format: src/data/staging.ts), validates it, and:
 *   · resolves every investor and person named in the run to an existing file (by website domain,
 *     LinkedIn URL, then normalised name) or creates one, sourced from the fact that named it
 *   · inserts missing facts into existing YAML without reformatting anything already there
 *     (the yaml Document API keeps untouched keys byte-for-byte), recording each fact's source
 *   · creates new startup files when the run has every required field
 *   · never overwrites a differing value: two sources that disagree go to conflicts.md
 *   · appends candidates to data/candidates/<category>.yaml and writes verify results to verify.md
 * Writes summary.md next to the staging files. Run `npm run data:check` afterwards.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isMap, isSeq, parse as parseYaml, parseDocument, type Document, YAMLMap, YAMLSeq } from "yaml";
import { INVESTOR_KEY_ORDER, InvestorFile } from "../src/data/files";
import { get, host, insertKey, normName, plain, replaceBatchFounded, same, slug, sourceKey, type Prov } from "./lib/doc";
import { altLine, beats, pickBest, provOf, type PickCtx } from "./lib/pick";
import { promoteDoc, recheckTracked } from "./lib/promote";
import { StagingFile, type StagingDoc } from "../src/data/staging";
import { loadStore } from "../src/data/store";
import { dataPath, today } from "./lib/yaml";
import { domain, normName as recallName, readCanaries, readDiscovery, recall, recallReport, type DiscoveryEntry } from "./lib/recall";

type Party = { name: string; kind: "org" | "person"; type?: string; website?: string; linkedin?: string };

const run = process.argv[2];
if (!run || run.startsWith("--")) throw new Error("Usage: npm run data:merge -- <run-id> [--dry]");
const dry = process.argv.includes("--dry");
const dir = dataPath("_staging", run);
if (!existsSync(dir)) throw new Error(`No staging run at ${dir}`);
const now = today();

/* 1. Read and validate staging */
const docs: StagingDoc[] = [];
const invalid: string[] = [];
const discovery: DiscoveryEntry[] = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json") && x !== "enrich-queue.json").sort()) {
  const raw = JSON.parse(readFileSync(join(dir, f), "utf8"));
  if (Array.isArray(raw)) {
    // A discovery list (one entry per company found). Never dropped here: queued for enrich.
    discovery.push(...raw.filter((e) => e && typeof e.name === "string"));
    continue;
  }
  const r = StagingFile.safeParse(raw);
  if (r.success) docs.push(r.data);
  else invalid.push(`${f}: ${r.error.issues.slice(0, 5).map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
}
if (invalid.length) {
  console.error(`Invalid staging files (fix and re-run; nothing was written):\n${invalid.join("\n")}`);
  process.exit(1);
}

const { store } = loadStore();
const conflicts: string[] = [];
const notes: string[] = [];
const verify: string[] = [];
const created = { startups: 0, investors: 0, people: 0 };
const firmStats = { firms: 0, fields: 0, funds: 0, programs: 0, team: 0, thesis: 0, pitch: 0 };
const inserted = { fields: 0, rounds: 0, participants: 0, people: 0, programs: 0, candidates: 0 };
const touched = new Set<string>();
const promotion = { promoted: [] as string[], held: [] as string[] };

/* Files are edited through yaml Documents and written once at the end. */
const open = new Map<string, Document>();
function doc(path: string): Document | null {
  if (open.has(path)) return open.get(path)!;
  if (!existsSync(path)) return null;
  const text = readFileSync(path, "utf8");
  const d = parseDocument(text);
  if (d.toString({ lineWidth: 0, minContentWidth: 0 }) !== text) {
    notes.push(`${path.replace(`${process.cwd()}/`, "")}: not in canonical form, skipped to avoid reformatting (normalise it by hand first)`);
    return null;
  }
  open.set(path, d);
  return d;
}
function newDoc(path: string, schema: string, value: Record<string, unknown>) {
  const d = parseDocument("{}\n");
  d.contents = d.createNode(value) as never;
  (d.contents as unknown as YAMLMap).commentBefore = ` yaml-language-server: $schema=../../schemas/${schema}`;
  open.set(path, d);
  return d;
}

/* 2. Investor and person resolution */
const investorBy = { host: new Map<string, string>(), name: new Map<string, string>() };
for (const i of store.investors) {
  investorBy.name.set(normName(i.name), i.id);
  if (i.links.website) investorBy.host.set(host(i.links.website), i.id);
}
// Folded duplicates (data/investor-aliases.yaml): an old name resolves to the firm it was folded into, never a new file.
{
  const aliasPath = dataPath("investor-aliases.yaml");
  if (existsSync(aliasPath)) {
    const a = (parseYaml(readFileSync(aliasPath, "utf8")) ?? {}) as { aliases?: { name: string; id: string }[] };
    for (const x of a.aliases ?? []) if (!investorBy.name.has(normName(x.name)) && store.investors.some((i) => i.id === x.id)) investorBy.name.set(normName(x.name), x.id);
  }
}
const personBy = { linkedin: new Map<string, string>(), name: new Map<string, string>() };
for (const p of store.people) {
  personBy.name.set(normName(p.name), p.id);
  if (p.links.linkedin) personBy.linkedin.set(p.links.linkedin.replace(/\/$/, "").toLowerCase(), p.id);
}
const taken = new Set([...store.investors.map((i) => i.id), ...store.people.map((p) => p.id), ...store.startups.map((s) => s.id)]);
const freshId = (name: string) => {
  let id = slug(name) || "unnamed";
  for (let n = 2; taken.has(id); n++) id = `${slug(name)}-${n}`;
  taken.add(id);
  return id;
};

function resolveOrg(p: Party, prov: Prov) {
  const id = (p.website && investorBy.host.get(host(p.website))) || investorBy.name.get(normName(p.name));
  if (id) return id;
  const nid = freshId(p.name);
  const d = newDoc(dataPath("investors", `${nid}.yaml`), "investor.schema.json", { id: nid, name: p.name, type: p.type ?? "other", ...(p.website ? { links: { website: p.website } } : {}), source: "first-seen", confidence: prov.confidence === "high" ? "high" : "medium", sources: {} });
  const k = sourceKey(d, prov);
  (d.contents as YAMLMap).set("source", k);
  investorBy.name.set(normName(p.name), nid);
  if (p.website) investorBy.host.set(host(p.website), nid);
  if (!p.type) notes.push(`investors/${nid}.yaml: type not given, set to "other"; check it`);
  created.investors++;
  return nid;
}
function resolvePerson(name: string, linkedin: string | undefined, headline: string, prov: Prov) {
  const id = (linkedin && personBy.linkedin.get(linkedin.replace(/\/$/, "").toLowerCase())) || personBy.name.get(normName(name));
  if (id) return id;
  const nid = freshId(name);
  const d = newDoc(dataPath("people", `${nid}.yaml`), "person.schema.json", { id: nid, name, headline, source: "role", confidence: prov.confidence === "high" ? "high" : "medium", sources: {} });
  const k = sourceKey(d, prov);
  (d.contents as YAMLMap).set("source", k);
  personBy.name.set(normName(name), nid);
  if (linkedin) personBy.linkedin.set(linkedin.replace(/\/$/, "").toLowerCase(), nid);
  created.people++;
  return nid;
}
const resolveParty = (p: Party, prov: Prov) => (p.kind === "person" ? resolvePerson(p.name, p.linkedin, "Angel investor", prov) : resolveOrg(p, prov));

/* 3. Facts that disagree inside the run itself */
type FieldFact = { value: unknown } & Prov;
const staged = new Map<string, { name: string; fields: Map<string, FieldFact[]>; s: StagingDoc["startups"][number][]; category?: string }>();
for (const d of docs)
  for (const s of d.startups) {
    const e = staged.get(s.id) ?? { name: s.name, fields: new Map<string, FieldFact[]>(), s: [] as StagingDoc["startups"][number][], category: d.category };
    e.s.push(s);
    for (const [k, f] of Object.entries(s.fields)) if (f) e.fields.set(k, [...(e.fields.get(k) ?? []), f as FieldFact]);
    staged.set(s.id, e);
  }
/** URLs compare after normalising: lower-case host, no default port, no trailing slash; for a website, www. is the bare domain. */
function normUrl(v: string, website = false) {
  try {
    const u = new URL(v);
    let host = u.hostname.toLowerCase();
    if (website) host = host.replace(/^www\./, "");
    const port = u.port && !((u.protocol === "https:" && u.port === "443") || (u.protocol === "http:" && u.port === "80")) ? `:${u.port}` : "";
    return `${website ? "" : `${u.protocol}//`}${host}${port}${u.pathname.replace(/\/+$/, "")}${u.search}${u.hash}`;
  } catch {
    return v;
  }
}
/** Equal values, or URLs equal after normalising: not a conflict, the existing value stays. */
const sameValue = (a: unknown, b: unknown, website = false) => same(a, b) || (typeof a === "string" && typeof b === "string" && /^https?:\/\//.test(a) && normUrl(a, website) === normUrl(b, website));
const show = (f: FieldFact) => `${JSON.stringify(f.value)} (${f.source_url})`;

const PERSON_ORDER = ["id", "name", "headline", "location", "links", "source", "confidence", "field_sources", "experience", "education", "affiliations", "media", "sources"];
const LINK_FIELDS = new Set(["website", "careers", "x", "linkedin", "github", "youtube"]);
const REQUIRED_NEW = ["website", "one_liner", "description", "category", "stage"];

/** Appends lines to a startup's review list (no duplicates). */
function addReview(d: Document, root: YAMLMap, lines: Iterable<string>) {
  const list = [...lines];
  if (!list.length) return;
  let review = get(root, "review") as YAMLSeq | undefined;
  if (!isSeq(review)) {
    insertKey(d, root, "review", []);
    review = get(root, "review") as YAMLSeq;
    review.flow = false;
  }
  const have = new Set(review.items.map((it) => String(plain(it))));
  for (const t of list) if (!have.has(t)) review.items.push(d.createNode(t));
}
const investorHosts = new Set(store.investors.map((i) => (i.links.website ? host(i.links.website) : "")).filter(Boolean));

/* 4. Startups */
for (const [id, e] of staged) {
  const path = dataPath("startups", `${id}.yaml`);
  const agreed = new Map<string, FieldFact>();
  // Samuel ruling 2026-11-18: sources disagree → pick the best-sourced value, losers to review as alt: lines.
  const alts: string[] = [];
  const existingSite = store.startups.find((x) => x.id === id)?.links.website;
  const ctx: PickCtx = { website: existingSite ?? (e.fields.get("website")?.[0]?.value as string | undefined), investorHosts };
  for (const [k, list] of e.fields) {
    const distinct = list.filter((f, i) => list.findIndex((g) => sameValue(g.value, f.value, k === "website")) === i);
    const best = pickBest(list, ctx);
    agreed.set(k, best);
    if (distinct.length > 1) for (const f of distinct) if (!sameValue(f.value, best.value, k === "website")) alts.push(altLine(k, f.value, f.source_url));
  }

  let d = doc(path);
  if (!d) {
    if (existsSync(path)) continue; // non-canonical, noted above
    // Archived (the known cut): never re-created silently; restore first if the new facts qualify it.
    if (existsSync(dataPath("archive", "startups", `${id}.yaml`))) {
      notes.push(`startups/${id}: archived, not merged; if this run's facts qualify it, npm run data:unarchive ${id} and merge again`);
      continue;
    }
    const missing = REQUIRED_NEW.filter((k) => !agreed.has(k));
    if (missing.length) {
      notes.push(`startups/${id}: not created, missing sourced ${missing.join(", ")}`);
      continue;
    }
    const first = agreed.get("website")!;
    d = newDoc(path, "startup.schema.json", { id, name: e.name, one_liner: agreed.get("one_liner")!.value, description: agreed.get("description")!.value, category: agreed.get("category")!.value, stage: agreed.get("stage")!.value, links: { website: first.value }, last_verified: now, source: "profile", confidence: first.confidence === "high" ? "high" : "medium", sources: {} });
    (d.contents as YAMLMap).set("source", sourceKey(d, first));
    taken.add(id);
    created.startups++;
  }
  const root = d.contents as YAMLMap;
  const fieldSources = () => {
    let m = get(root, "field_sources") as YAMLMap | undefined;
    if (!isMap(m)) {
      insertKey(d!, root, "field_sources", {});
      m = get(root, "field_sources") as YAMLMap;
    }
    return m;
  };

  for (const [k, f] of agreed) {
    const inLinks = LINK_FIELDS.has(k);
    let target = root;
    if (inLinks) {
      let links = get(root, "links") as YAMLMap | undefined;
      if (!isMap(links)) {
        insertKey(d, root, "links", {});
        links = get(root, "links") as YAMLMap;
      }
      target = links;
    }
    const existing = plain(target.get(k, true));
    if (k === "founded" && existing !== undefined && typeof f.value === "number" && replaceBatchFounded(d, root, f.value, f)) {
      inserted.fields++;
      continue;
    }
    if (existing !== undefined) {
      if (sameValue(existing, f.value, k === "website")) continue;
      const field = inLinks ? `links.${k}` : k;
      const fsKey = plain((get(root, "field_sources") as YAMLMap | undefined)?.get?.(field)) as string | undefined;
      const cur = provOf(plain(get(root, "sources")) as Record<string, { url: string; kind?: string; publisher?: string }>, fsKey);
      if (cur && beats(f, cur, ctx)) {
        target.set(k, f.value);
        fieldSources().set(field, sourceKey(d, f));
        alts.push(altLine(field, existing, cur.source_url));
        inserted.fields++;
      } else alts.push(altLine(field, f.value, f.source_url));
      continue;
    }
    if (inLinks) target.set(k, f.value);
    else insertKey(d, root, k, f.value);
    fieldSources().set(inLinks ? `links.${k}` : k, sourceKey(d, f));
    inserted.fields++;
  }

  // A sourced exit (acquired, listed, shut down): keep the startup, record the exit with that source.
  const st = agreed.get("status");
  if (st && st.value !== "active" && get(root, "exit") === undefined) {
    insertKey(d, root, "exit", { date: st.published ?? st.retrieved, note: st.quote ?? `Status: ${String(st.value)}`, source: sourceKey(d, st), confidence: st.confidence });
    inserted.fields++;
  }
  touched.add(id);

  // Verify notes (per startup and per fact) → review list. Never rendered.
  const noteTexts = new Set<string>();
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) {
      if (k === "notes" && Array.isArray(x)) for (const n of x as { text: string; source_url?: string }[]) noteTexts.add(`note: ${n.text}${n.source_url ? ` (${n.source_url})` : ""}`);
      else walk(x);
    }
  };
  e.s.forEach(walk);
  alts.forEach((a) => noteTexts.add(a));
  if (noteTexts.size) {
    let review = get(root, "review") as YAMLSeq | undefined;
    if (!isSeq(review)) {
      insertKey(d, root, "review", []);
      review = get(root, "review") as YAMLSeq;
      review.flow = false;
    }
    const have = new Set(review.items.map((it) => String(plain(it))));
    for (const t of noteTexts) if (!have.has(t)) review.items.push(d.createNode(t));
  }

  for (const s of e.s) {
    // Rounds: match by round + date (or round + month); insert new ones in date order, add missing participants
    let rounds = get(root, "rounds") as YAMLSeq | undefined;
    if (!isSeq(rounds) && s.rounds.length) {
      insertKey(d, root, "rounds", []);
      rounds = get(root, "rounds") as YAMLSeq;
    }
    for (const r of s.rounds) {
      const leads = r.leads.map((p) => resolveParty(p, r));
      const others = r.investors.map((p) => resolveParty(p, r)).filter((x) => !leads.includes(x));
      const match = rounds!.items.find((it) => {
        const v = plain(it) as { round: string; date: string };
        return v.round === r.round && (v.date === r.date || v.date.slice(0, 7) === r.date.slice(0, 7));
      }) as YAMLMap | undefined;
      if (match) {
        const v = plain(match) as { amount_usd_m?: number; valuation_usd_m?: number; leads?: string[]; investors?: string[] };
        // Amount / valuation disagree: the better-sourced value wins (the round then cites that source).
        const roundAlts: string[] = [];
        const cur = provOf(plain(get(root, "sources")) as Record<string, { url: string; kind?: string; publisher?: string }>, (v as { source?: string }).source, (v as { confidence?: "high" | "medium" | "low" }).confidence);
        for (const [key, label] of [["amount_usd_m", "amount"], ["valuation_usd_m", "valuation"]] as const) {
          const theirs = r[key];
          const ours = v[key];
          if (theirs !== undefined && ours === undefined) {
            // Gap fill: the round had no amount/valuation; the new source states it, so the round now cites that source.
            if (v[key === "amount_usd_m" ? "valuation_usd_m" : "amount_usd_m"] === undefined) {
              match.set("source", sourceKey(d, r));
              match.set("confidence", r.confidence);
            }
            match.set(key, theirs);
            if (key === "valuation_usd_m") match.set("valuation_basis", r.valuation_basis ?? "post");
            inserted.fields++;
            continue;
          }
          if (theirs === undefined || ours === undefined || theirs === ours) continue;
          if (cur && beats(r, cur, ctx)) {
            match.set(key, theirs);
            match.set("source", sourceKey(d, r));
            match.set("confidence", r.confidence);
            roundAlts.push(altLine(`${r.round} ${r.date} ${label}`, ours, cur.source_url));
            inserted.fields++;
          } else roundAlts.push(altLine(`${r.round} ${r.date} ${label}`, theirs, r.source_url));
        }
        addReview(d, root, roundAlts);
        const have = new Set([...(v.leads ?? []), ...(v.investors ?? [])]);
        const add = [...leads, ...others].filter((x) => !have.has(x));
        if (add.length) {
          let inv = match.get("investors", true) as unknown as YAMLSeq | undefined;
          if (!isSeq(inv)) {
            match.set("investors", []);
            inv = match.get("investors", true) as unknown as YAMLSeq;
          }
          inv.flow = false;
          for (const x of add) inv.items.push(d.createNode(x));
          inserted.participants += add.length;
          notes.push(`${id} ${r.round} ${r.date}: added ${add.join(", ")} as participants (source ${r.source_url}); leads unchanged`);
        }
        continue;
      }
      const node = Object.fromEntries(Object.entries({ round: r.round, date: r.date, amount_usd_m: r.amount_usd_m, valuation_usd_m: r.valuation_usd_m, valuation_basis: r.valuation_usd_m !== undefined ? (r.valuation_basis ?? "post") : undefined, leads, investors: others, source: sourceKey(d, r), confidence: r.confidence }).filter(([, v]) => v !== undefined));
      const at = rounds!.items.findIndex((it) => (plain(it) as { date: string }).date < r.date);
      if (at < 0) rounds!.items.push(d.createNode(node));
      else rounds!.items.splice(at, 0, d.createNode(node));
      inserted.rounds++;
    }

    // People: founders and executives
    let people = get(root, "people") as YAMLSeq | undefined;
    for (const p of s.people) {
      const pid = resolvePerson(p.name, p.linkedin?.value, `${p.role}, ${e.name}`, p);
      if (!isSeq(people)) {
        insertKey(d, root, "people", []);
        people = get(root, "people") as YAMLSeq;
      }
      if (!people.items.some((it) => (plain(it) as { person: string }).person === pid)) {
        people.items.push(d.createNode({ person: pid, role: p.role, founder: p.founder, source: sourceKey(d, p), confidence: p.confidence }));
        inserted.people++;
      }
      // Profile links and location onto the person file, each with its own source
      const pd = doc(dataPath("people", `${pid}.yaml`));
      if (!pd) continue;
      const proot = pd.contents as YAMLMap;
      for (const [k, f] of [["linkedin", p.linkedin], ["x", p.x]] as const) {
        if (!f) continue;
        let links = proot.get("links", true) as unknown as YAMLMap | undefined;
        if (!isMap(links)) {
          insertKey(pd, proot, "links", {}, PERSON_ORDER);
          links = proot.get("links", true) as unknown as YAMLMap;
        }
        const cur = plain(links.get(k, true));
        if (cur && !sameValue(cur, f.value)) conflicts.push(`- **people/${pid}.links.${k}**: file has ${cur}, run found ${show(f)}`);
        if (cur) continue;
        links.set(k, f.value);
        let fs = proot.get("field_sources", true) as unknown as YAMLMap | undefined;
        if (!isMap(fs)) {
          insertKey(pd, proot, "field_sources", {}, PERSON_ORDER);
          fs = proot.get("field_sources", true) as unknown as YAMLMap;
        }
        fs.set(`links.${k}`, sourceKey(pd, f));
        inserted.fields++;
      }
      if (p.location && proot.get("location") === undefined) {
        insertKey(pd, proot, "location", p.location.value, PERSON_ORDER);
        inserted.fields++;
      }
    }

    // Programs (accelerators, incubators)
    let programs = get(root, "programs") as YAMLSeq | undefined;
    for (const p of s.programs) {
      const pid = resolveOrg({ ...p.program, type: p.program.type ?? "accelerator" }, p);
      if (!isSeq(programs)) {
        insertKey(d, root, "programs", []);
        programs = get(root, "programs") as YAMLSeq;
      }
      if (programs.items.some((it) => (plain(it) as { program: string }).program === pid)) continue;
      programs.items.push(d.createNode(Object.fromEntries(Object.entries({ program: pid, batch: p.batch, year: p.year, source: sourceKey(d, p), confidence: p.confidence }).filter(([, v]) => v !== undefined))));
      inserted.programs++;
    }
  }
}

/* 4b. Firms (job enrich-firm): facts into existing data/investors files. Insert missing, never reformat; a differing
   value is replaced only when the run's source is strictly better, the loser goes to the firm's review list. */
const FIRM_LINKS = new Set(["website", "x", "linkedin"]);
for (const doc0 of docs)
  for (const f of doc0.firms) {
    const path = dataPath("investors", `${f.id}.yaml`);
    const d = doc(path);
    if (!d) {
      notes.push(`investors/${f.id}: ${existsSync(path) ? "not canonical, skipped" : "no such investor file, skipped (firm runs only enrich existing files)"}`);
      continue;
    }
    firmStats.firms++;
    const root = d.contents as YAMLMap;
    const alts: string[] = [];
    const firmCtx: PickCtx = { website: (plain((get(root, "links") as YAMLMap | undefined)?.get?.("website")) as string | undefined) ?? (f.fields.website?.value as string | undefined), investorHosts: new Set() };
    const srcMap = () => plain(get(root, "sources")) as Record<string, { url: string; kind?: string; publisher?: string }>;
    const fieldSources = () => {
      let m = get(root, "field_sources") as YAMLMap | undefined;
      if (!isMap(m)) {
        insertKey(d, root, "field_sources", {}, INVESTOR_KEY_ORDER);
        m = get(root, "field_sources") as YAMLMap;
      }
      return m;
    };
    for (const [k, fact] of Object.entries(f.fields)) {
      if (!fact) continue;
      const inLinks = FIRM_LINKS.has(k);
      let target = root;
      if (inLinks) {
        let links = get(root, "links") as YAMLMap | undefined;
        if (!isMap(links)) {
          insertKey(d, root, "links", {}, INVESTOR_KEY_ORDER);
          links = get(root, "links") as YAMLMap;
        }
        target = links;
      }
      const field = inLinks ? `links.${k}` : k;
      const existing = plain(target.get(k, true));
      const empty = existing === undefined || (Array.isArray(existing) && existing.length === 0);
      if (!empty) {
        if (sameValue(existing, fact.value, k === "website")) {
          // Same value: record the better source when the file had none for this field.
          if (!plain((get(root, "field_sources") as YAMLMap | undefined)?.get?.(field))) fieldSources().set(field, sourceKey(d, fact));
          continue;
        }
        const fsKey = plain((get(root, "field_sources") as YAMLMap | undefined)?.get?.(field)) as string | undefined;
        // type: the file's type came from the first article that named the firm; the firm's own site wins.
        // No per-field source: the value came in with the file (directory listing or first article), so judge it by the file's source.
        const cur = provOf(srcMap(), fsKey ?? (plain(get(root, "source")) as string));
        if (cur && beats(fact, cur, firmCtx)) {
          target.set(k, fact.value);
          fieldSources().set(field, sourceKey(d, fact));
          alts.push(altLine(field, existing, cur.source_url));
          firmStats.fields++;
        } else alts.push(altLine(field, fact.value, fact.source_url));
        continue;
      }
      if (inLinks) target.set(k, fact.value);
      else insertKey(d, root, k, fact.value, INVESTOR_KEY_ORDER);
      fieldSources().set(field, sourceKey(d, fact));
      firmStats.fields++;
    }
    const strip = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)));
    const provKeys = ["notes", "source_url", "source_title", "publisher", "source_kind", "published", "retrieved", "confidence", "quote"];
    const body = (o: Record<string, unknown>) => strip(Object.fromEntries(Object.entries(o).filter(([k]) => !provKeys.includes(k))));
    /** True when every key of `staged` already has the same value in `have` (a re-run of the same fact). */
    const sameBody = (have: unknown, staged: Record<string, unknown>) => !!have && typeof have === "object" && Object.entries(staged).every(([k, v]) => same((have as Record<string, unknown>)[k], v));
    if (f.thesis) {
      if (get(root, "thesis") === undefined) {
        const sectors = [...new Set(f.thesis.sectors.map((x) => x.toLowerCase().replace(/[^a-z0-9 &+.-]+/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean))];
        insertKey(d, root, "thesis", { ...body({ ...f.thesis, sectors }), source: sourceKey(d, f.thesis), confidence: f.thesis.confidence }, INVESTOR_KEY_ORDER);
        firmStats.thesis++;
      } else if (!sameBody(plain(get(root, "thesis")), body(f.thesis))) alts.push(altLine("thesis", body(f.thesis), f.thesis.source_url));
    }
    if (f.pitch) {
      if (get(root, "pitch") === undefined) {
        insertKey(d, root, "pitch", { ...body(f.pitch), source: sourceKey(d, f.pitch), confidence: f.pitch.confidence }, INVESTOR_KEY_ORDER);
        firmStats.pitch++;
      } else if (!sameBody(plain(get(root, "pitch")), body(f.pitch))) alts.push(altLine("pitch", body(f.pitch), f.pitch.source_url));
    }
    const seq = (key: string) => {
      let s = get(root, key) as YAMLSeq | undefined;
      if (!isSeq(s)) {
        insertKey(d, root, key, [], INVESTOR_KEY_ORDER);
        s = get(root, key) as YAMLSeq;
      }
      s.flow = false;
      return s;
    };
    for (const fund of f.funds) {
      const list = get(root, "funds") as YAMLSeq | undefined;
      const hit = isSeq(list) ? (list.items.find((it) => normName((plain(it) as { name: string }).name) === normName(fund.name)) as YAMLMap | undefined) : undefined;
      if (hit) {
        const v = plain(hit) as { size_usd_m?: number; vintage?: number };
        if (fund.size_usd_m !== undefined && v.size_usd_m !== undefined && v.size_usd_m !== fund.size_usd_m) alts.push(altLine(`funds.${fund.name}.size_usd_m`, fund.size_usd_m, fund.source_url));
        continue;
      }
      seq("funds").items.push(d.createNode({ ...body(fund), source: sourceKey(d, fund), confidence: fund.confidence }));
      firmStats.funds++;
    }
    for (const pr of f.programs) {
      const list = get(root, "programs") as YAMLSeq | undefined;
      if (isSeq(list) && list.items.some((it) => normName((plain(it) as { name: string }).name) === normName(pr.name))) continue;
      seq("programs").items.push(d.createNode({ ...body(pr), source: sourceKey(d, pr), confidence: pr.confidence }));
      firmStats.programs++;
    }
    for (const t of f.team) {
      const firmName = String(plain(get(root, "name")));
      const pid = resolvePerson(t.name, t.linkedin?.value, `${t.role}, ${firmName}`, t);
      const pd = doc(dataPath("people", `${pid}.yaml`));
      if (!pd) continue;
      const proot = pd.contents as YAMLMap;
      let aff = proot.get("affiliations", true) as unknown as YAMLSeq | undefined;
      if (isSeq(aff) && aff.items.some((it) => (plain(it) as { investor: string }).investor === f.id)) continue;
      if (!isSeq(aff)) {
        insertKey(pd, proot, "affiliations", [], PERSON_ORDER);
        aff = proot.get("affiliations", true) as unknown as YAMLSeq;
      }
      aff.flow = false;
      aff.items.push(pd.createNode(strip({ investor: f.id, role: t.role, focus: t.focus, source: sourceKey(pd, t), confidence: t.confidence })));
      for (const [k, lf] of [["linkedin", t.linkedin], ["x", t.x]] as const) {
        if (!lf) continue;
        let links = proot.get("links", true) as unknown as YAMLMap | undefined;
        if (!isMap(links)) {
          insertKey(pd, proot, "links", {}, PERSON_ORDER);
          links = proot.get("links", true) as unknown as YAMLMap;
        }
        if (plain(links.get(k, true))) continue;
        links.set(k, lf.value);
        let fs = proot.get("field_sources", true) as unknown as YAMLMap | undefined;
        if (!isMap(fs)) {
          insertKey(pd, proot, "field_sources", {}, PERSON_ORDER);
          fs = proot.get("field_sources", true) as unknown as YAMLMap;
        }
        fs.set(`links.${k}`, sourceKey(pd, lf));
      }
      firmStats.team++;
    }
    // Notes and alt: lines → the firm's review list (never shown).
    const lines = new Set<string>(alts);
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) {
        if (k === "notes" && Array.isArray(x)) for (const n of x as { text: string; source_url?: string }[]) lines.add(`note: ${n.text}${n.source_url ? ` (${n.source_url})` : ""}`);
        else walk(x);
      }
    };
    walk(f);
    if (lines.size) {
      let review = get(root, "review") as YAMLSeq | undefined;
      if (!isSeq(review)) {
        insertKey(d, root, "review", [], INVESTOR_KEY_ORDER);
        review = get(root, "review") as YAMLSeq;
      }
      review.flow = false;
      const have = new Set(review.items.map((it) => String(plain(it))));
      for (const t of lines) if (!have.has(t)) review.items.push(d.createNode(t));
    }
  }

/* 5. Candidates */
for (const d of docs) {
  if (!d.candidates.length) continue;
  if (!d.category) {
    notes.push(`${d.agent}: candidates without a category, skipped`);
    continue;
  }
  const path = dataPath("candidates", `${d.category}.yaml`);
  const cd = doc(path) ?? (existsSync(path) ? null : newDoc(path, "candidates.schema.json", { category: d.category, updated: now, items: [] }));
  if (!cd) continue;
  const root = cd.contents as YAMLMap;
  root.set("updated", now);
  const items = root.get("items", true) as unknown as YAMLSeq;
  for (const c of d.candidates) {
    const hit = items.items.find((it) => (plain(it) as { name: string }).name.toLowerCase() === c.name.toLowerCase()) as YAMLMap | undefined;
    if (hit) {
      const v = plain(hit) as { decision: string };
      if (v.decision !== c.decision) conflicts.push(`- **candidates/${d.category} ${c.name}**: file says ${v.decision}, run says ${c.decision}: ${c.reason} (${c.source_url})`);
      continue;
    }
    items.items.push(cd.createNode(Object.fromEntries(Object.entries({ name: c.name, website: c.website, decision: c.decision, reason: c.reason, startup: c.decision === "included" ? slug(c.name) : undefined, source_url: c.source_url, retrieved: c.retrieved }).filter(([, v]) => v !== undefined))));
    inserted.candidates++;
  }
}

/* 6. Verify results: reported, never applied automatically */
for (const d of docs)
  for (const c of d.checks) {
    verify.push(`- ${c.verdict.toUpperCase()} ${c.target} — ${c.source_url}${c.quote ? ` — “${c.quote}”` : ""}${c.correction !== undefined ? ` — page says ${JSON.stringify(c.correction)}` : ""}`);
    if (c.verdict === "contradicted") conflicts.push(`- **verify ${c.target}**: page says ${JSON.stringify(c.correction)} (${c.source_url})`);
  }

/* 6b. Discovery lists → enrich queue. Every entry is kept, including site_check: failed (flagged). */
let queued = 0;
if (discovery.length) {
  const tracked = new Set(store.startups.flatMap((x) => [recallName(x.name), domain(x.links.website)]).filter(Boolean));
  const seen = new Map<string, DiscoveryEntry & { needs_site_check?: boolean; already_tracked?: boolean }>();
  for (const e of discovery) {
    const key = domain(e.website) || recallName(e.name);
    const prev = seen.get(key);
    const entry = { ...prev, ...e, needs_site_check: e.site_check === "failed" || prev?.needs_site_check || undefined, already_tracked: tracked.has(domain(e.website)) || tracked.has(recallName(e.name)) || undefined };
    seen.set(key, entry);
  }
  const queue = [...seen.values()];
  queued = queue.filter((q) => !q.already_tracked).length;
  writeFileSync(join(dir, "enrich-queue.json"), `${JSON.stringify(queue, null, 2)}\n`);
  notes.push(`discovery: ${discovery.length} entries → ${queue.length} unique, ${queued} to enrich (${queue.filter((q) => q.needs_site_check).length} flagged needs_site_check), written to enrich-queue.json`);
}

/* 6c. Promote: a touched discovered startup that now meets the inclusion rules becomes tracked; one that
   does not stays discovered with the unmet rules in its review list. A touched tracked startup that a new
   fact now disqualifies (pre-2016, no funding, no signal) is demoted to discovered with the reason. --no-promote skips this. */
if (!process.argv.includes("--no-promote")) {
  const investorsById = new Map(store.investors.map((i) => [i.id, i]));
  for (const [path, d] of open)
    if (path.includes(`${dataPath("investors")}/`)) {
      const v = InvestorFile.safeParse(d.toJSON());
      if (v.success) investorsById.set(v.data.id, v.data);
    }
  for (const id of touched) {
    const d = open.get(dataPath("startups", `${id}.yaml`));
    if (!d) continue;
    const t = recheckTracked(d, investorsById);
    if (t.result === "demoted") promotion.held.push(`${id} (demoted: ${t.unmet.join("; ")})`);
    const r = promoteDoc(d, investorsById);
    if (r.result === "promoted") promotion.promoted.push(id);
    else if (r.result === "held") promotion.held.push(`${id} (${r.unmet.join("; ")})`);
    else if (r.result === "invalid") notes.push(`startups/${id}: not promoted, ${r.note}`);
  }
}

/* 7. Write */
if (!dry) {
  for (const [path, d] of open) {
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, d.toString({ lineWidth: 0, minContentWidth: 0 }));
  }
}
const summary = [
  `# Merge ${run} (${now})${dry ? " — dry run, nothing written" : ""}`,
  "",
  `Staging files: ${docs.length}. Created: ${created.startups} startups, ${created.investors} investors, ${created.people} people.`,
  `Inserted: ${inserted.fields} fields, ${inserted.rounds} rounds, ${inserted.participants} participants, ${inserted.people} people links, ${inserted.programs} programs, ${inserted.candidates} candidates.`,
  `Firms enriched: ${firmStats.firms} (${firmStats.fields} fields, ${firmStats.thesis} theses, ${firmStats.pitch} pitch, ${firmStats.funds} funds, ${firmStats.programs} programs, ${firmStats.team} team links).`,
  `Promoted to tracked: ${promotion.promoted.length}. Still discovered: ${promotion.held.length}.`,
  `Conflicts: ${conflicts.length} (see conflicts.md). Notes: ${notes.length}. Verify checks: ${verify.length}.`,
  "",
  ...(promotion.promoted.length ? ["## Promoted", ...promotion.promoted.map((n) => `- ${n}`), ""] : []),
  ...(promotion.held.length ? ["## Not promoted", ...promotion.held.map((n) => `- ${n}`), ""] : []),
  ...(notes.length ? ["## Notes", ...notes.map((n) => `- ${n}`)] : []),
].join("\n");
writeFileSync(join(dir, "summary.md"), `${summary}\n`);
writeFileSync(join(dir, "conflicts.md"), `# Conflicts in ${run}\n\nNothing below was written. Resolve each by hand with the higher-priority source (docs/RESEARCH.md).\n\n${conflicts.join("\n") || "None."}\n`);
if (verify.length) writeFileSync(join(dir, "verify.md"), `# Verify results for ${run}\n\n${verify.join("\n")}\n`);
console.log(summary);
console.log(recallReport(recall(loadStore().store, readDiscovery(process.cwd(), dir), readCanaries())));
console.log(`Next: npm run data:check`);
