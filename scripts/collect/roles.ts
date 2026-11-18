/**
 * npm run collect:roles [-- --only <startup id>] [--core] [--no-detect]
 * Syncs data/roles/<id>.yaml from each startup's public job board: new roles get first_seen, listed
 * roles get last_seen = today, roles gone from the board become closed (never deleted).
 *
 * Startups without `ats` are auto-detected, most trusted first:
 *   1. job-board links on the careers page and the home page (Greenhouse, Lever, Ashby, Workable, Rippling)
 *   2. probing public board APIs with slugs guessed from the name and domain, accepted only when the
 *      board proves it belongs to the company (Greenhouse/Workable board name matches, or the postings
 *      mention the company name or domain)
 * A detected board is written back into the startup YAML as a minimal `ats:` key insert (no reformat).
 * Boards on an ATS without a public API are reported, not stored.
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { RolesDoc } from "../../src/data/files";
import { loadStore } from "../../src/data/store";
import { arg, getJson, politeFetch } from "../lib/http";
import { clean, dataPath, today, writeRoles } from "../lib/yaml";
import { genericName } from "./roles-rules";
import { roleCategory } from "../../src/data/role-category";

interface Job {
  id: string;
  title: string;
  team: string;
  location: string;
  remote: boolean;
  url: string;
  text: string;
}
interface Board {
  /** Display name of the board, when the API gives one. */
  name?: string;
  jobs: Job[];
}

const strip = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

const BOARDS: Record<string, (board: string) => Promise<Board | null>> = {
  async greenhouse(b) {
    const d = await getJson<{ jobs: { id: number; title: string; absolute_url: string; content?: string; location?: { name?: string }; departments?: { name: string }[] }[] }>(`https://boards-api.greenhouse.io/v1/boards/${b}/jobs?content=true`, { quiet: true });
    if (!d) return null;
    const meta = await getJson<{ name?: string }>(`https://boards-api.greenhouse.io/v1/boards/${b}`, { quiet: true });
    return { name: meta?.name, jobs: d.jobs.map((j) => ({ id: String(j.id), title: j.title, team: j.departments?.[0]?.name ?? "", location: j.location?.name ?? "", remote: /remote/i.test(j.location?.name ?? ""), url: j.absolute_url, text: strip(j.content ?? "").slice(0, 4000) })) };
  },
  async lever(b) {
    const d = await getJson<{ id: string; text: string; hostedUrl: string; workplaceType?: string; descriptionPlain?: string; categories?: { team?: string; location?: string } }[]>(`https://api.lever.co/v0/postings/${b}?mode=json`, { quiet: true });
    return d ? { jobs: d.map((j) => ({ id: j.id, title: j.text, team: j.categories?.team ?? "", location: j.categories?.location ?? "", remote: j.workplaceType === "remote" || /remote/i.test(j.categories?.location ?? ""), url: j.hostedUrl, text: (j.descriptionPlain ?? "").slice(0, 4000) })) } : null;
  },
  async ashby(b) {
    const d = await getJson<{ jobs: { id: string; title: string; department?: string; team?: string; location?: string; isRemote?: boolean; jobUrl: string; isListed?: boolean; descriptionPlain?: string }[] }>(`https://api.ashbyhq.com/posting-api/job-board/${b}`, { quiet: true });
    return d ? { jobs: d.jobs.filter((j) => j.isListed !== false).map((j) => ({ id: j.id, title: j.title, team: j.department || j.team || "", location: j.location ?? "", remote: Boolean(j.isRemote), url: j.jobUrl, text: (j.descriptionPlain ?? "").slice(0, 4000) })) } : null;
  },
  async workable(b) {
    const d = await getJson<{ name: string; jobs: { shortcode: string; title: string; department?: string; city?: string; country?: string; telecommuting?: boolean; url: string }[] }>(`https://apply.workable.com/api/v1/widget/accounts/${b}`, { quiet: true });
    return d ? { name: d.name, jobs: d.jobs.map((j) => ({ id: j.shortcode, title: j.title, team: j.department ?? "", location: [j.city, j.country].filter(Boolean).join(", "), remote: Boolean(j.telecommuting), url: j.url, text: "" })) } : null;
  },
  async rippling(b) {
    const d = await getJson<{ uuid: string; name: string; department?: { label?: string }; url: string; workLocation?: { label?: string } }[]>(`https://api.rippling.com/platform/api/ats/v1/board/${b}/jobs`, { quiet: true });
    return Array.isArray(d) ? { jobs: d.map((j) => ({ id: j.uuid, title: j.name, team: j.department?.label ?? "", location: j.workLocation?.label ?? "", remote: /remote/i.test(j.workLocation?.label ?? ""), url: j.url, text: "" })) } : null;
  },
};

/** Job-board link patterns, in the order they are trusted. */
const LINKS: [string, RegExp][] = [
  ["greenhouse", /(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io\/(?:embed\/job_board(?:\/js)?\?for=)?([a-z0-9_-]+)/i],
  ["greenhouse", /boards-api\.greenhouse\.io\/v1\/boards\/([a-z0-9_-]+)/i],
  ["lever", /jobs(?:\.eu)?\.lever\.co\/([a-z0-9_.-]+)/i],
  ["ashby", /jobs\.ashbyhq\.com\/([a-z0-9_.%-]+)/i],
  ["ashby", /api\.ashbyhq\.com\/posting-api\/job-board\/([a-z0-9_.-]+)/i],
  ["workable", /apply\.workable\.com\/([a-z0-9_-]+)/i],
  ["rippling", /ats\.rippling\.com\/([a-z0-9_-]+)\/jobs/i],
];
/** Boards we can recognise but not read (no public API). */
const UNSUPPORTED: [string, RegExp][] = [
  ["teamtailor", /([a-z0-9-]+)\.teamtailor\.com/i],
  ["personio", /([a-z0-9-]+)\.jobs\.personio\.(?:de|com)/i],
  ["smartrecruiters", /jobs\.smartrecruiters\.com\/([a-z0-9_-]+)/i],
  ["workday", /([a-z0-9-]+)\.wd\d+\.myworkdayjobs\.com/i],
  ["bamboohr", /([a-z0-9-]+)\.bamboohr\.com\/(?:careers|jobs)/i],
  ["gem", /jobs\.gem\.com\/([a-z0-9_-]+)/i],
  ["dover", /app\.dover\.com\/jobs\/([a-z0-9_-]+)/i],
  ["breezy", /([a-z0-9-]+)\.breezy\.hr/i],
  ["recruitee", /([a-z0-9-]+)\.recruitee\.com/i],
  ["jazzhr", /([a-z0-9-]+)\.applytojob\.com/i],
];
const SKIP_BOARDS = new Set(["embed", "v1", "jobs", "js", "www", "api", "boards", "for", "careers"]);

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
  const path = dataPath("startups", `${id}.yaml`);
  const text = readFileSync(path, "utf8");
  if (/^ats:/m.test(text)) return;
  const block = `ats:\n  type: ${type}\n  board: ${board}\n`;
  const at = text.search(/^(news_query|last_verified):/m);
  if (at < 0) return;
  writeFileSync(path, text.slice(0, at) + block + text.slice(at));
}

const only = arg("only");
// --core: only the startups in data/core.yaml (npm run data:core)
const coreIds = process.argv.includes("--core") ? new Set(readFileSync("data/core.yaml", "utf8").match(/^    - (\S+)$/gm)?.map((l) => l.trim().slice(2)) ?? []) : null;
// --from <id>: resume an interrupted run (skip ids sorting before <id>)
const fromId = process.argv.includes("--from") ? process.argv[process.argv.indexOf("--from") + 1] : null;
const detect = !process.argv.includes("--no-detect");
const { store, errors } = loadStore();
if (errors.length) console.warn(`data/ has ${errors.length} errors; continuing for roles only`);
const now = today();
const report = { boards: 0, detectedLink: 0, detectedProbe: 0, unsupported: [] as string[], none: [] as string[], byAts: {} as Record<string, number> };

for (const s of store.startups) {
  if (only && s.id !== only) continue;
  if (coreIds && !coreIds.has(s.id)) continue;
  if (fromId && s.id < fromId) continue;
  let ats = s.ats ? { type: s.ats.type as string, board: s.ats.board } : null;
  let board: Board | null = null;

  if (!ats && detect) {
    // 1. Links on the careers page and the home page
    const html = (s.links.careers ? await page(s.links.careers) : "") + (await page(s.links.website));
    for (const [type, re] of LINKS) {
      const m = html.match(new RegExp(re.source, "gi"))?.map((x) => x.match(re)?.[1]).find((b) => b && !SKIP_BOARDS.has(b.toLowerCase()));
      if (!m) continue;
      const b = decodeURIComponent(m).replace(/[?#].*$/, "").toLowerCase();
      const got = await BOARDS[type](b);
      if (got) {
        ats = { type, board: b };
        board = got;
        report.detectedLink++;
        break;
      }
    }
    if (!ats) {
      const un = UNSUPPORTED.map(([t, re]) => [t, html.match(re)?.[1]] as const).find(([, b]) => b);
      if (un) report.unsupported.push(`${s.id} (${un[0]}:${un[1]})`);
    }
    // 2. Probe public APIs with guessed slugs, validated
    if (!ats && !report.unsupported.some((u) => u.startsWith(`${s.id} `))) {
      probe: for (const g of slugGuesses(s.name, s.links.website))
        for (const type of ["ashby", "greenhouse", "lever"]) {
          const got = await BOARDS[type](g);
          if (got && owns(got, s.name, s.links.website)) {
            ats = { type, board: g };
            board = got;
            report.detectedProbe++;
            break probe;
          }
        }
    }
    if (ats) insertAts(s.id, ats.type, ats.board);
  }

  if (!ats) {
    report.none.push(s.id);
    continue;
  }
  board ??= BOARDS[ats.type] ? await BOARDS[ats.type](ats.board) : null;
  if (!board) {
    console.warn(`${s.id}: board ${ats.type}/${ats.board} unavailable, roles left unchanged`);
    continue;
  }
  report.boards++;
  report.byAts[ats.type] = (report.byAts[ats.type] ?? 0) + 1;

  const prev = store.roles.find((r) => r.startup === s.id)?.roles ?? [];
  const byId = new Map(prev.map((r) => [r.id, r]));
  const live = new Set<string>();
  let added = 0;
  for (const j of board.jobs) {
    if (!j.title) continue; // boards occasionally list untitled postings; schema requires a title
    const id = `${ats.type}:${ats.board}:${j.id}`.toLowerCase();
    live.add(id);
    const old = byId.get(id);
    if (!old) added++;
    byId.set(id, clean({ id, title: j.title, team: j.team, location: j.location, remote: j.remote, url: j.url, first_seen: old?.first_seen ?? now, last_seen: now, status: "open" as const, category: roleCategory(j.title, j.team) }));
  }
  let closed = 0;
  for (const [id, r] of byId)
    if (!live.has(id) && r.status === "open") {
      byId.set(id, { ...r, status: "closed" });
      closed++;
    }
  const doc: RolesDoc = { startup: s.id, board: `${ats.type}:${ats.board}`, checked: now, roles: [...byId.values()].sort((a, b) => a.id.localeCompare(b.id)) };
  writeRoles(doc);
  console.log(`${s.id}: ${ats.type}/${ats.board} ${board.jobs.length} open (${added} new, ${closed} closed)`);
}

const total = only ? 1 : store.startups.length;
console.log(`\nroles: ${report.boards}/${total} startups with a readable board (${Object.entries(report.byAts).map(([k, v]) => `${k} ${v}`).join(", ")}); detected ${report.detectedLink} from links, ${report.detectedProbe} by probing`);
if (report.unsupported.length) console.log(`unsupported ATS: ${report.unsupported.join(", ")}`);
console.log(`no board found: ${report.none.length}`);
