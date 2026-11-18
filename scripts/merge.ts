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
import { isMap, isSeq, parseDocument, type Document, YAMLMap, YAMLSeq } from "yaml";
import { InvestorFile, STARTUP_KEY_ORDER, StartupFile } from "../src/data/files";
import { MIN_FOUNDED, signals } from "../src/data/inclusion";
import { StagingFile, type StagingDoc } from "../src/data/staging";
import { loadStore } from "../src/data/store";
import { dataPath, today } from "./lib/yaml";
import { domain, normName as recallName, readCanaries, readDiscovery, recall, recallReport, type DiscoveryEntry } from "./lib/recall";

type Prov = { source_url: string; source_title?: string; publisher?: string; source_kind?: string; published?: string; retrieved: string; confidence: "high" | "medium" | "low"; quote?: string };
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

/** Insert a key into a map at its schema position, leaving every other key untouched. */
function insertKey(d: Document, map: YAMLMap, key: string, value: unknown, order: string[] = STARTUP_KEY_ORDER) {
  const pair = d.createPair(key, value);
  const at = order.indexOf(key);
  const idx = at < 0 ? -1 : map.items.findIndex((p) => order.indexOf(String((p.key as { value?: unknown })?.value ?? p.key)) > at);
  if (idx < 0) map.items.push(pair);
  else map.items.splice(idx, 0, pair);
}
const get = (m: YAMLMap, k: string): unknown => m.get(k, true);
const plain = (v: unknown) => (v && typeof v === "object" && "toJSON" in (v as object) ? (v as { toJSON(): unknown }).toJSON() : v);

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const normName = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/\b(inc|llc|lp|ltd|the)\b\.?/g, "").replace(/[^a-z0-9]/g, "");
const host = (u?: string) => {
  try {
    return u ? new URL(u).host.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
};

/** Source key for a fact inside one file's `sources:` map; reuses the key when the URL is already there. */
function sourceKey(d: Document, p: Prov) {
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
  map.items.push(d.createPair(k, Object.fromEntries(Object.entries({ url: p.source_url, title: p.source_title || p.source_url, publisher: p.publisher, kind: p.source_kind ?? (p.publisher && host(p.source_url).includes(slug(p.publisher).split("-")[0]) ? "company" : "press"), published: p.published, retrieved: p.retrieved }).filter(([, v]) => v !== undefined))));
  return k;
}

/* 2. Investor and person resolution */
const investorBy = { host: new Map<string, string>(), name: new Map<string, string>() };
for (const i of store.investors) {
  investorBy.name.set(normName(i.name), i.id);
  if (i.links.website) investorBy.host.set(host(i.links.website), i.id);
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
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** URLs compare after normalising: lower-case host, no default port, no trailing slash; for a website, www. is the bare domain. */
function normUrl(v: string, website = false) {
  try {
    const u = new URL(v);
    let host = u.hostname.toLowerCase();
    if (website) host = host.replace(/^www\./, "");
    const port = u.port && !((u.protocol === "https:" && u.port === "443") || (u.protocol === "http:" && u.port === "80")) ? `:${u.port}` : "";
    return `${u.protocol}//${host}${port}${u.pathname.replace(/\/+$/, "")}${u.search}${u.hash}`;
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

/* 4. Startups */
for (const [id, e] of staged) {
  const path = dataPath("startups", `${id}.yaml`);
  const agreed = new Map<string, FieldFact>();
  for (const [k, list] of e.fields) {
    const distinct = list.filter((f, i) => list.findIndex((g) => sameValue(g.value, f.value, k === "website")) === i);
    if (distinct.length > 1) conflicts.push(`- **${id}.${k}**: sources disagree: ${distinct.map(show).join(" vs ")}`);
    else agreed.set(k, list.sort((a, b) => (a.confidence === "high" ? -1 : 1) - (b.confidence === "high" ? -1 : 1))[0]);
  }

  let d = doc(path);
  if (!d) {
    if (existsSync(path)) continue; // non-canonical, noted above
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
    if (existing !== undefined) {
      if (!sameValue(existing, f.value, k === "website")) conflicts.push(`- **${id}.${inLinks ? "links." : ""}${k}**: file has ${JSON.stringify(existing)}, run found ${show(f)}`);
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
        if (r.amount_usd_m !== undefined && v.amount_usd_m !== undefined && v.amount_usd_m !== r.amount_usd_m) conflicts.push(`- **${id} ${r.round} ${r.date} amount**: file has ${v.amount_usd_m}, run found ${r.amount_usd_m} (${r.source_url})`);
        if (r.valuation_usd_m !== undefined && v.valuation_usd_m !== undefined && v.valuation_usd_m !== r.valuation_usd_m) conflicts.push(`- **${id} ${r.round} ${r.date} valuation**: file has ${v.valuation_usd_m}, run found ${r.valuation_usd_m} (${r.source_url})`);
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

/**
 * Stage follows from the latest sourced round: Pre-seed / Seed / Series A–C map to themselves, Series D and
 * later and Growth to "Series D+", anything unnamed (Other, Debt, Grant) to "Undisclosed". Never a separate fact.
 */
function stageFromRounds(rounds: { round: string; date: string }[]) {
  const latest = [...rounds].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!latest) return undefined;
  if (["Pre-seed", "Seed", "Series A", "Series B", "Series C"].includes(latest.round)) return latest.round as "Pre-seed" | "Seed" | "Series A" | "Series B" | "Series C";
  if (/^Series [D-G]$|^Growth$/.test(latest.round)) return "Series D+" as const;
  return "Undisclosed" as const;
}

/* 6c. Promote: a touched discovered startup that now meets the inclusion rules becomes tracked; one that
   does not stays discovered with the unmet rules in its review list. --no-promote skips this. */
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
    const root = d.contents as YAMLMap;
    if (plain(root.get("tier")) !== "discovered") continue;
    const parsed = StartupFile.safeParse(d.toJSON());
    if (!parsed.success) {
      notes.push(`startups/${id}: not promoted, file does not validate yet (${parsed.error.issues[0]?.path.join(".")}: ${parsed.error.issues[0]?.message})`);
      continue;
    }
    const x = parsed.data;
    // Stage follows from the sourced rounds when the run did not state it.
    const derivedStage = x.stage ?? stageFromRounds(x.rounds);
    const unmet: string[] = [];
    if (x.status !== "active") unmet.push(`exited (${x.status})`);
    if (x.founded === undefined) unmet.push("no sourced founding year");
    else if (x.founded < MIN_FOUNDED) unmet.push(`pre-${MIN_FOUNDED} (founded ${x.founded})`);
    if (!x.rounds.length) unmet.push("no sourced round");
    else if (!signals(x, investorsById).length) unmet.push("no inclusion signal");

    const review = (plain(root.get("review")) as string[] | undefined) ?? [];
    const kept = review.filter((r) => !r.startsWith("not promoted: ") && r !== "needs description");
    // A missing description does not block promotion; it is flagged for enrich instead.
    if (!x.description) kept.push("needs description");
    if (!unmet.length) {
      root.set("tier", "tracked");
      if (!x.stage && derivedStage) insertKey(d, root, "stage", derivedStage);
      if (!same(kept, review)) {
        if (root.get("review") === undefined) insertKey(d, root, "review", kept);
        else root.set("review", kept);
      }
      promotion.promoted.push(id);
    } else {
      const next = [...kept, ...unmet.map((u) => `not promoted: ${u}`)];
      if (!same(next, review)) {
        if (root.get("review") === undefined) insertKey(d, root, "review", next);
        else root.set("review", next);
      }
      promotion.held.push(`${id} (${unmet.join("; ")})`);
    }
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
