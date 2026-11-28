/**
 * npm run collect:roles [-- --only <id,id>] [--core] [--careers] [--no-detect] [--no-pages] [--from <id>] [--concurrency 4]
 * Syncs data/roles/<id>.yaml from each startup's public job board: new roles get first_seen, listed
 * roles get last_seen = today, roles gone from the board become closed (never deleted).
 *
 * Startups without `ats` are auto-detected, most trusted first:
 *   1. job-board links on the careers page and the home page (static HTML). Readers: Greenhouse, Lever,
 *      Ashby, Workable, Rippling, Gem, BambooHR, Breezy, Recruitee, Personio, SmartRecruiters, Freshteam,
 *      Dover, Workday (scripts/lib/ats.ts)
 *   2. probing Greenhouse/Lever/Ashby with slugs guessed from the name and domain, accepted only when the
 *      board proves it belongs to the company (board name matches, or the postings mention the company
 *      name or domain)
 *   3. the careers page rendered in headless Chromium: board links in the rendered DOM and the board API
 *      calls the page makes (embedded widgets), same readers as 1
 *   4. no readable board: Claude Haiku extracts the roles from the rendered careers page (or the hosted page
 *      of a board without a public API, e.g. Teamtailor, HiBob, Comeet), each tied to a posting link on the
 *      page that is on the company's site or a job-board host and answers (scripts/lib/careers-page.ts).
 *      Needs ANTHROPIC_API_KEY; skipped with --no-pages. Stored as board `page:<url>`, never as `ats:`.
 * A board found in 1–3 is written back into the startup YAML as a minimal `ats:` key insert (no reformat).
 * A board linked from the company's own page is trusted when its id resembles the company name or domain,
 * or it is the only board linked; any other linked board must pass the same ownership check as probing.
 * --careers: only startups with a careers link and no `ats` (the set step 3–4 are for).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { RolesDoc } from "../../src/data/files";
import { ATS_TYPES } from "../../src/data/schema";
import { loadStore } from "../../src/data/store";
import { arg, politeFetch } from "../lib/http";
import { BOARDS, findBoards, findUnsupported, type Board, type Candidate, type Job } from "../lib/ats";
import { apiAvailable, closeBrowser, llmExtract, pageInput, render, usable, vetRoles, type Extracted, type RawExtraction, type Rendered } from "../lib/careers-page";
import { clean, dataPath, readCoreIds, today, writeRoles } from "../lib/yaml";
import { genericName } from "./roles-rules";
import { roleCategory } from "../../src/data/role-category";

async function page(url: string) {
  try {
    const r = await politeFetch(url, { headers: { Accept: "text/html,*/*" } });
    return r.ok ? await r.text() : "";
  } catch {
    return "";
  }
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
function slugGuesses(name: string, website: string) {
  const host = new URL(website).host.replace(/^www\./, "");
  const root = host.split(".")[0];
  const base = name.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();
  const words = base.split(/\s+/);
  const stripped = words.filter((w) => !["ai", "labs", "lab", "inc", "technologies", "technology", "robotics", "systems", "the"].includes(w));
  return [...new Set([root, words.join(""), words.join("-"), stripped.join(""), `${root}ai`].filter((g) => g && g.length > 2))].slice(0, 5);
}

/** Does this probed board belong to this company? Domain in the postings always counts; the name only when it is distinctive. */
function owns(board: Board, name: string, website: string) {
  const host = new URL(website).host.replace(/^www\./, "");
  const jobs = board.jobs.slice(0, 15);
  if (jobs.some((j) => j.text.toLowerCase().includes(host) || j.url.toLowerCase().includes(host))) return true;
  if (genericName(name)) return false;
  if (board.name) return norm(board.name) === norm(name) || norm(board.name).startsWith(norm(name));
  const n = name.toLowerCase();
  return jobs.length > 0 && jobs.filter((j) => j.text.toLowerCase().includes(n)).length >= Math.min(2, jobs.length);
}

/** Insert `ats:` before news_query / last_verified without touching anything else in the file. */
function insertAts(id: string, type: string, board: string) {
  if (!(ATS_TYPES as readonly string[]).includes(type)) return;
  const path = dataPath("startups", `${id}.yaml`);
  const text = readFileSync(path, "utf8");
  if (/^ats:/m.test(text)) return;
  const block = `ats:\n  type: ${type}\n  board: ${/^[a-z][a-z0-9_.\/-]*$/i.test(board) ? board : JSON.stringify(board)}\n`;
  const at = text.search(/^(news_query|last_verified):/m);
  if (at < 0) return;
  writeFileSync(path, text.slice(0, at) + block + text.slice(at));
}

/** First candidate board that reads and that this company can be shown to own. */
async function tryBoards(cands: Candidate[], tried: Set<string>, name: string, website: string) {
  for (const c of cands) {
    const key = `${c.type}:${c.board.toLowerCase()}`;
    if (tried.has(key)) continue;
    tried.add(key);
    const got = await BOARDS[c.type](c.board);
    if (!got) continue;
    if (c.named || cands.length === 1 || owns(got, name, website)) return { ats: { type: c.type, board: c.board }, board: got };
  }
  return null;
}

const only = arg("only")?.split(",");
// --core: only the startups in data/core.yaml (npm run data:core)
const coreIds = process.argv.includes("--core") ? readCoreIds() : null;
// --from <id>: resume an interrupted run (skip ids sorting before <id>)
const fromId = arg("from") ?? null;
const detect = !process.argv.includes("--no-detect");
const careersOnly = process.argv.includes("--careers");
const pages = !process.argv.includes("--no-pages");
const concurrency = Number(arg("concurrency") ?? 4);
// --stage-pages <dir>: when the Claude API is not available, save each rendered careers page (and the model input) for
// extraction outside this script; --ingest <dir>: read <id>.p<n>.out.json extractions from that dir, vet and write them.
const stageDir = arg("stage-pages");
const ingestDir = arg("ingest");
if (stageDir) mkdirSync(stageDir, { recursive: true });
const { store, errors } = loadStore();
if (errors.length) console.warn(`data/ has ${errors.length} errors; continuing for roles only`);
const now = today();
const report = { boards: 0, pages: 0, pageRoles: 0, pageNone: 0, pageDropped: 0, staged: 0, detectedLink: 0, detectedRendered: 0, detectedProbe: 0, unsupported: [] as string[], none: [] as string[], byAts: {} as Record<string, number> };

const queue = store.startups.filter((s) => {
  if (only && !only.includes(s.id)) return false;
  if (coreIds && !coreIds.has(s.id)) return false;
  if (fromId && s.id < fromId) return false;
  if (careersOnly && (s.ats || !s.links.careers)) return false;
  if (ingestDir && !existsSync(join(ingestDir, `${s.id}.json`))) return false;
  return true;
});

/** Merge a fresh list of jobs into the startup's roles file. */
function sync(id: string, boardKey: string, idPrefix: string, jobs: Job[], partial = false) {
  const prev = store.roles.find((r) => r.startup === id)?.roles ?? [];
  const byId = new Map(prev.map((r) => [r.id, r]));
  const live = new Set<string>();
  let added = 0;
  for (const j of jobs) {
    if (!j.title) continue; // boards occasionally list untitled postings; schema requires a title
    const rid = `${idPrefix}:${j.id}`.toLowerCase();
    live.add(rid);
    const old = byId.get(rid);
    if (!old) added++;
    byId.set(rid, clean({ id: rid, title: j.title, team: j.team, location: j.location, remote: j.remote, url: j.url, first_seen: old?.first_seen ?? now, last_seen: now, status: "open" as const, category: roleCategory(j.title, j.team) }));
  }
  let closed = 0;
  for (const [rid, r] of byId)
    if (!partial && !live.has(rid) && r.status === "open") {
      byId.set(rid, { ...r, status: "closed" });
      closed++;
    }
  const doc: RolesDoc = { startup: id, board: boardKey, checked: now, roles: [...byId.values()].sort((a, b) => a.id.localeCompare(b.id)) };
  writeRoles(doc);
  return { added, closed };
}

/** Extract roles from the first page that yields some; write them. True when the roles file was written. */
async function fromPages(id: string, sites: string[], list: Rendered[], get: (pg: Rendered) => Promise<RawExtraction | null>) {
  let best: { ex: Extracted; pg: Rendered } | null = null;
  for (const pg of list) {
    const raw = await get(pg);
    if (!raw) continue;
    const ex = await vetRoles(pg, raw, sites);
    report.pageDropped += ex.dropped.length;
    if (ex.dropped.length) console.log(`  ${id}: dropped ${ex.dropped.length} (${ex.dropped.slice(0, 3).map((d) => `${d.title}: ${d.reason}`).join("; ")})`);
    if (ex.jobs.length) {
      best = { ex, pg };
      break;
    }
    best ??= { ex, pg };
  }
  if (!best) return false;
  const { ex, pg } = best;
  const had = store.roles.some((x) => x.startup === id);
  if (!ex.jobs.length && !(ex.noOpenings && had)) {
    if (ex.noOpenings) report.pageNone++;
    return false;
  }
  const host = new URL(pg.url).host.replace(/^www\./, "");
  const { added, closed } = sync(id, `page:${pg.url}`, `page:${host}`, ex.jobs);
  report.pages++;
  report.pageRoles += ex.jobs.length;
  console.log(`${id}: page ${pg.url} ${ex.jobs.length} open (${added} new, ${closed} closed)`);
  return true;
}

/** --ingest: extractions made outside the script for staged pages. */
async function ingest(s: (typeof queue)[number]) {
  const st = JSON.parse(readFileSync(join(ingestDir!, `${s.id}.json`), "utf8")) as { sites: string[]; pages: Rendered[] };
  const outs = st.pages.map((_, i) => join(ingestDir!, `${s.id}.p${i}.out.json`));
  const read = async (pg: Rendered) => {
    const f = outs[st.pages.indexOf(pg)];
    if (!existsSync(f)) return null;
    try {
      return JSON.parse(readFileSync(f, "utf8")) as RawExtraction;
    } catch {
      console.warn(`  ${s.id}: bad JSON in ${f}`);
      return null;
    }
  };
  if (!(await fromPages(s.id, st.sites, st.pages, read))) report.none.push(s.id);
}

async function one(s: (typeof queue)[number]) {
  if (ingestDir) return ingest(s);
  let ats = s.ats ? { type: s.ats.type as string, board: s.ats.board } : null;
  let board: Board | null = null;

  if (!ats && detect) {
    const tried = new Set<string>();
    // 1. Links on the careers page and the home page
    const html = (s.links.careers ? await page(s.links.careers) : "") + (await page(s.links.website));
    const hit = await tryBoards(findBoards(html, s.name, s.links.website), tried, s.name, s.links.website);
    if (hit) {
      ({ ats, board } = hit);
      report.detectedLink++;
    }
    let hosted = ats ? null : findUnsupported(html);
    // 2. Probe public APIs with guessed slugs, validated
    if (!ats && !hosted) {
      probe: for (const g of slugGuesses(s.name, s.links.website))
        for (const type of ["ashby", "greenhouse", "lever"]) {
          if (tried.has(`${type}:${g}`)) continue;
          const got = await BOARDS[type](g);
          if (got && owns(got, s.name, s.links.website)) {
            ats = { type, board: g };
            board = got;
            report.detectedProbe++;
            break probe;
          }
        }
    }
    // 3–4. Render the careers page: embedded boards, else extract the roles from the page itself
    if (!ats && s.links.careers) {
      const r = await render(s.links.careers);
      if (r) {
        const got = await tryBoards(findBoards(r.blob, s.name, s.links.website), tried, s.name, s.links.website);
        if (got) {
          ({ ats, board } = got);
          report.detectedRendered++;
        }
        hosted ??= ats ? null : findUnsupported(r.blob);
      }
      if (!ats && pages && r && usable(r)) {
        const sites = [s.links.website, s.links.careers].map((u) => new URL(u).host.replace(/^www\./, ""));
        const staged: Rendered[] = [r];
        let done = await fromPages(s.id, sites, staged, (pg) => llmExtract(pg));
        if (!done && hosted && apiAvailable()) {
          const h = await render(hosted.url);
          if (h && usable(h)) done = await fromPages(s.id, sites, [h], (pg) => llmExtract(pg));
        }
        if (done) return;
        if (!apiAvailable() && stageDir) {
          const h = hosted && hosted.url !== r.url && hosted.url !== s.links.careers ? await render(hosted.url) : null;
          if (h && usable(h)) staged.push(h);
          writeFileSync(join(stageDir, `${s.id}.json`), JSON.stringify({ id: s.id, name: s.name, sites, pages: staged.map((pg) => ({ ...pg, blob: "" })) }));
          staged.forEach((pg, i) => writeFileSync(join(stageDir, `${s.id}.p${i}.txt`), `COMPANY: ${s.name} (${s.links.website})\n${pageInput(pg)}`));
          report.staged++;
          return;
        }
      }
      if (!ats && hosted) report.unsupported.push(`${s.id} (${hosted.type}:${hosted.url})`);
    }
    if (ats) insertAts(s.id, ats.type, ats.board);
  }

  if (!ats) {
    report.none.push(s.id);
    return;
  }
  board ??= BOARDS[ats.type] ? await BOARDS[ats.type](ats.board) : null;
  if (!board) {
    console.warn(`${s.id}: board ${ats.type}/${ats.board} unavailable, roles left unchanged`);
    return;
  }
  report.boards++;
  report.byAts[ats.type] = (report.byAts[ats.type] ?? 0) + 1;
  const { added, closed } = sync(s.id, `${ats.type}:${ats.board}`, `${ats.type}:${ats.board}`, board.jobs, board.partial);
  console.log(`${s.id}: ${ats.type}/${ats.board} ${board.jobs.length} open (${added} new, ${closed} closed${board.partial ? ", partial read" : ""})`);
}

let next = 0;
await Promise.all(
  Array.from({ length: Math.max(1, concurrency) }, async () => {
    while (next < queue.length) {
      const s = queue[next++];
      try {
        await one(s);
      } catch (e) {
        console.warn(`${s.id}: ${(e as Error).message}`);
      }
    }
  }),
);
await closeBrowser();

console.log(`\nroles: ${report.boards}/${queue.length} startups with a readable board (${Object.entries(report.byAts).map(([k, v]) => `${k} ${v}`).join(", ")}); detected ${report.detectedLink} from links, ${report.detectedRendered} from the rendered careers page, ${report.detectedProbe} by probing`);
console.log(`careers pages: ${report.pages} startups with ${report.pageRoles} roles extracted, ${report.pageNone} say no openings, ${report.pageDropped} roles dropped (no posting link / off-site / dead)`);
if (report.unsupported.length) console.log(`board without public API, no roles extracted: ${report.unsupported.join(", ")}`);
if (report.staged) console.log(`staged ${report.staged} careers pages in ${stageDir} for extraction (then --ingest ${stageDir})`);
console.log(`no board found: ${report.none.length}`);
