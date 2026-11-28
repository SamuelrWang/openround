/**
 * Public job-board readers for collect:roles, and the link patterns that find a board on a company page.
 * Every reader hits a public, unauthenticated JSON/XML endpoint the board itself serves to its own widget
 * or careers page. A reader returns null when the board does not exist (404) or cannot be read.
 */
import { getJson, politeFetch } from "./http";

export interface Job {
  id: string;
  title: string;
  team: string;
  location: string;
  remote: boolean;
  url: string;
  text: string;
}
export interface Board {
  /** Display name of the board or company, when the API gives one. */
  name?: string;
  jobs: Job[];
  /** True when a later page failed or the page cap was hit: the list is not the whole board. */
  partial?: boolean;
}

const strip = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const isRemote = (...s: (string | undefined | null)[]) => s.some((x) => /remote/i.test(x ?? ""));

async function getText(url: string) {
  try {
    const r = await politeFetch(url, { headers: { Accept: "application/xml, text/xml, */*" } });
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  }
}
const xmlTag = (block: string, tag: string) => block.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`))?.[1]?.trim() ?? "";

export const BOARDS: Record<string, (board: string) => Promise<Board | null>> = {
  async greenhouse(b) {
    const d = await getJson<{ jobs: { id: number; title: string; absolute_url: string; content?: string; location?: { name?: string }; departments?: { name: string }[] }[] }>(`https://boards-api.greenhouse.io/v1/boards/${b}/jobs?content=true`, { quiet: true });
    if (!d) return null;
    const meta = await getJson<{ name?: string }>(`https://boards-api.greenhouse.io/v1/boards/${b}`, { quiet: true });
    return { name: meta?.name, jobs: d.jobs.map((j) => ({ id: String(j.id), title: j.title, team: j.departments?.[0]?.name ?? "", location: j.location?.name ?? "", remote: isRemote(j.location?.name), url: j.absolute_url, text: strip(j.content ?? "").slice(0, 4000) })) };
  },
  async lever(b) {
    const d = await getJson<{ id: string; text: string; hostedUrl: string; workplaceType?: string; descriptionPlain?: string; categories?: { team?: string; location?: string } }[]>(`https://api.lever.co/v0/postings/${b}?mode=json`, { quiet: true });
    return d ? { jobs: d.map((j) => ({ id: j.id, title: j.text, team: j.categories?.team ?? "", location: j.categories?.location ?? "", remote: j.workplaceType === "remote" || isRemote(j.categories?.location), url: j.hostedUrl, text: (j.descriptionPlain ?? "").slice(0, 4000) })) } : null;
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
    return Array.isArray(d) ? { jobs: d.map((j) => ({ id: j.uuid, title: j.name, team: j.department?.label ?? "", location: j.workLocation?.label ?? "", remote: isRemote(j.workLocation?.label), url: j.url, text: "" })) } : null;
  },
  /** Gem job board: api.gem.com/job_board/v0/<slug>/job_posts/ (same shape as Greenhouse). */
  async gem(b) {
    const d = await getJson<{ id: string; title: string; absolute_url: string; content_plain?: string; location?: { name?: string }; location_type?: string; departments?: { name: string }[] }[]>(`https://api.gem.com/job_board/v0/${b}/job_posts/`, { quiet: true });
    return Array.isArray(d) ? { jobs: d.map((j) => ({ id: j.id, title: j.title, team: j.departments?.[0]?.name ?? "", location: j.location?.name ?? "", remote: j.location_type === "remote" || isRemote(j.location?.name), url: j.absolute_url, text: (j.content_plain ?? "").slice(0, 4000) })) } : null;
  },
  /** BambooHR careers site: <sub>.bamboohr.com/careers/list. */
  async bamboohr(b) {
    const d = await getJson<{ result: { id: string; jobOpeningName: string; departmentLabel?: string; location?: { city?: string; state?: string }; isRemote?: boolean | null; locationType?: string }[] }>(`https://${b}.bamboohr.com/careers/list`, { quiet: true });
    return d?.result ? { jobs: d.result.map((j) => ({ id: String(j.id), title: j.jobOpeningName, team: j.departmentLabel ?? "", location: [j.location?.city, j.location?.state].filter(Boolean).join(", "), remote: Boolean(j.isRemote) || j.locationType === "1", url: `https://${b}.bamboohr.com/careers/${j.id}`, text: "" })) } : null;
  },
  /** Breezy HR: <sub>.breezy.hr/json. */
  async breezy(b) {
    const d = await getJson<{ id: string; name: string; url: string; department?: string; location?: { name?: string; is_remote?: boolean }; company?: { name?: string } }[]>(`https://${b}.breezy.hr/json`, { quiet: true });
    return Array.isArray(d) ? { name: d[0]?.company?.name, jobs: d.map((j) => ({ id: j.id, title: j.name, team: j.department ?? "", location: j.location?.name ?? "", remote: Boolean(j.location?.is_remote), url: j.url, text: "" })) } : null;
  },
  /** Recruitee: <sub>.recruitee.com/api/offers/. */
  async recruitee(b) {
    const d = await getJson<{ offers: { id: number; title: string; department?: string; location?: string; remote?: boolean; careers_url: string; status?: string; company_name?: string; description?: string }[] }>(`https://${b}.recruitee.com/api/offers/`, { quiet: true });
    return d?.offers ? { name: d.offers[0]?.company_name, jobs: d.offers.filter((j) => !j.status || j.status === "published").map((j) => ({ id: String(j.id), title: j.title, team: j.department ?? "", location: j.location ?? "", remote: Boolean(j.remote), url: j.careers_url, text: strip(j.description ?? "").slice(0, 4000) })) } : null;
  },
  /** Personio: <host>/xml (board = full host, e.g. acme.jobs.personio.de). */
  async personio(b) {
    const x = await getText(`https://${b}/xml`);
    if (!x || !/<workzag-jobs/.test(x)) return null;
    const blocks = x.match(/<position>[\s\S]*?<\/position>/g) ?? [];
    return {
      name: blocks[0] ? xmlTag(blocks[0], "subcompany") : undefined,
      jobs: blocks.map((p) => ({ id: xmlTag(p, "id"), title: xmlTag(p, "name"), team: xmlTag(p, "department"), location: xmlTag(p, "office"), remote: isRemote(xmlTag(p, "office")), url: `https://${b}/job/${xmlTag(p, "id")}`, text: "" })),
    };
  },
  /** SmartRecruiters public postings API (board = company identifier, case-sensitive). */
  async smartrecruiters(b) {
    const jobs: Job[] = [];
    let name: string | undefined;
    let partial = false;
    for (let offset = 0; offset < 1000; offset += 100) {
      const d = await getJson<{ totalFound: number; content: { id: string; name: string; company?: { name?: string }; department?: { label?: string }; location?: { fullLocation?: string; city?: string; remote?: boolean } }[] }>(`https://api.smartrecruiters.com/v1/companies/${b}/postings?limit=100&offset=${offset}`, { quiet: true });
      if (!d?.content) return offset ? { name, jobs, partial: true } : null;
      name ??= d.content[0]?.company?.name;
      for (const j of d.content) jobs.push({ id: j.id, title: j.name, team: j.department?.label ?? "", location: (j.location?.fullLocation ?? j.location?.city ?? "").replace(/,\s*,/g, ","), remote: Boolean(j.location?.remote), url: `https://jobs.smartrecruiters.com/${b}/${j.id}`, text: "" });
      if (offset + 100 >= d.totalFound) break;
      if (offset + 100 >= 1000) partial = true;
    }
    // An unknown identifier answers 200 with zero postings: only a board with postings proves it exists.
    return jobs.length ? { name, jobs, partial } : null;
  },
  /** Freshteam careers widget: <sub>.freshteam.com/hire/widgets/jobs.json. */
  async freshteam(b) {
    const d = await getJson<{ jobs: { id: number; title: string; url: string; remote?: boolean; deleted?: boolean; branch_id?: number; job_role_id?: number }[]; branches?: { id: number; location?: string; name?: string }[]; job_roles?: { id: number; name: string }[] }>(`https://${b}.freshteam.com/hire/widgets/jobs.json`, { quiet: true });
    if (!d?.jobs) return null;
    const branch = new Map(d.branches?.map((x) => [x.id, x.location || x.name || ""]));
    const role = new Map(d.job_roles?.map((x) => [x.id, x.name]));
    return { jobs: d.jobs.filter((j) => !j.deleted).map((j) => ({ id: String(j.id), title: j.title, team: role.get(j.job_role_id ?? -1) ?? "", location: branch.get(j.branch_id ?? -1) ?? "", remote: Boolean(j.remote), url: j.url, text: "" })) };
  },
  /** Dover careers page: board = page slug (app.dover.com/jobs/<slug>). */
  async dover(b) {
    const page = await getJson<{ id: string; name?: string }>(`https://app.dover.com/api/v1/careers-page-slug/${b}`, { quiet: true });
    if (!page?.id) return null;
    const d = await getJson<{ results: { id: string; title: string; is_published?: boolean; is_sample?: boolean; workplace_type?: string; locations?: { name?: string }[] }[] }>(`https://app.dover.com/api/v1/careers-page/${page.id}/jobs`, { quiet: true });
    if (!d?.results) return null;
    return { name: page.name, jobs: d.results.filter((j) => j.is_published !== false && !j.is_sample).map((j) => ({ id: j.id, title: j.title, team: "", location: (j.locations ?? []).map((l) => l.name).filter(Boolean).join("; "), remote: j.workplace_type === "REMOTE", url: `https://app.dover.com/apply/${encodeURIComponent(page.name ?? b)}/${j.id}`, text: "" })) };
  },
  /** Workday candidate site: board = <tenant>.<wdN>/<site> (site is case-sensitive). */
  async workday(b) {
    const m = b.match(/^([a-z0-9-]+)\.(wd\d+)\/([A-Za-z0-9_-]+)$/i);
    if (!m) return null;
    const [, tenant, wd, site] = m;
    const host = `https://${tenant}.${wd}.myworkdayjobs.com`;
    const jobs: Job[] = [];
    let partial = false;
    for (let offset = 0; offset < 600; offset += 20) {
      let d: { total: number; jobPostings: { title: string; externalPath: string; locationsText?: string; remoteType?: string }[] } | null = null;
      try {
        const r = await politeFetch(`${host}/wday/cxs/${tenant}/${site}/jobs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ limit: 20, offset, searchText: "", appliedFacets: {} }) });
        if (r.ok) d = await r.json();
      } catch {
        d = null;
      }
      if (!d?.jobPostings) return offset ? { jobs, partial: true } : null;
      for (const j of d.jobPostings) jobs.push({ id: j.externalPath.split("_").pop() ?? j.externalPath, title: j.title, team: "", location: j.locationsText ?? "", remote: isRemote(j.locationsText, j.remoteType), url: `${host}/${site}${j.externalPath}`, text: "" });
      if (offset + 20 >= d.total || !d.jobPostings.length) break;
      if (offset + 20 >= 600) partial = true;
    }
    return { jobs, partial };
  },
};

/** Job-board link patterns, in the order they are trusted. Group 1 = board id. Also matched against network request URLs of a rendered page. */
export const LINKS: [string, RegExp][] = [
  ["greenhouse", /(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io\/(?:embed\/job_board(?:\/js)?\?for=)?([a-z0-9_-]+)/i],
  ["greenhouse", /boards-api\.greenhouse\.io\/v1\/boards\/([a-z0-9_-]+)/i],
  ["lever", /jobs(?:\.eu)?\.lever\.co\/([a-z0-9_.-]+)/i],
  ["lever", /api(?:\.eu)?\.lever\.co\/v0\/postings\/([a-z0-9_.-]+)/i],
  ["ashby", /jobs\.ashbyhq\.com\/([a-z0-9_.%-]+)/i],
  ["ashby", /api\.ashbyhq\.com\/posting-api\/job-board\/([a-z0-9_.-]+)/i],
  ["workable", /apply\.workable\.com\/(?:api\/v[0-9]\/(?:widget\/)?accounts\/)?([a-z0-9_-]+)/i],
  ["rippling", /ats\.rippling\.com\/([a-z0-9_-]+)\/jobs/i],
  ["gem", /jobs\.gem\.com\/([a-z0-9_-]+)/i],
  ["gem", /api\.gem\.com\/job_board\/v0\/([a-z0-9_-]+)/i],
  ["bamboohr", /\/\/([a-z0-9-]+)\.bamboohr\.com\/(?:careers|jobs)/i],
  ["breezy", /\/\/([a-z0-9-]+)\.breezy\.hr(?![a-z0-9.-])/i],
  ["recruitee", /\/\/([a-z0-9-]+)\.recruitee\.com/i],
  ["personio", /\/\/([a-z0-9-]+\.jobs\.personio\.(?:de|com))/i],
  ["smartrecruiters", /(?:jobs|careers)\.smartrecruiters\.com\/([A-Za-z0-9_-]+)/],
  ["smartrecruiters", /api\.smartrecruiters\.com\/v1\/companies\/([A-Za-z0-9_-]+)/],
  ["freshteam", /\/\/([a-z0-9-]+)\.freshteam\.com\/(?:jobs|hire)/i],
  ["dover", /app\.dover\.com\/(?:jobs|careers)\/([a-z0-9_-]+)/i],
  ["dover", /app\.dover\.com\/api\/v1\/careers-page-slug\/([a-z0-9_-]+)/i],
  ["workday", /\/\/([a-z0-9-]+\.wd\d+)\.myworkdayjobs\.com\/(?:[a-z]{2}-[a-z]{2}\/)?([A-Za-z0-9_-]+)/i],
];
/** Board ids that are never a company's board: path words, and the vendors' own "powered by" pages. */
export const SKIP_BOARDS = new Set(["embed", "v1", "v0", "jobs", "js", "www", "api", "boards", "for", "careers", "assets", "static", "cdn", "app", "help", "support", "images", "files", "gallery-cdn", "assets-cdn", "gem", "dover", "ashby", "lever", "greenhouse", "workable", "rippling", "bamboohr", "breezy", "recruitee", "personio", "smartrecruiters", "freshteam", "wday", "en-us", "login", "signup", "apply"]);
/** Workday paths that are not a candidate site. */
const WORKDAY_SKIP = /^(wday|en-[a-z]{2}|login|job|assets)$/i;

/** Boards recognised but not readable through a public API: their hosted page goes to page extraction instead. */
export const UNSUPPORTED: [string, RegExp][] = [
  ["teamtailor", /https?:\/\/(?:[a-z0-9-]+\.)?teamtailor\.com\/[^"'\s<>)]*/i],
  ["teamtailor", /https?:\/\/[a-z0-9-]+\.na\.teamtailor\.com[^"'\s<>)]*/i],
  ["hibob", /https?:\/\/[a-z0-9-]+\.careers\.hibob\.com[^"'\s<>)]*/i],
  ["comeet", /https?:\/\/www\.comeet\.(?:com|co)\/jobs\/[^"'\s<>)]+/i],
  ["polymer", /https?:\/\/jobs\.polymer\.co\/[a-z0-9_-]+/i],
  ["pinpoint", /https?:\/\/[a-z0-9-]+\.pinpointhq\.com[^"'\s<>)]*/i],
  ["jazzhr", /https?:\/\/[a-z0-9-]+\.applytojob\.com[^"'\s<>)]*/i],
  ["join", /https?:\/\/join\.com\/companies\/[a-z0-9_-]+/i],
  ["paylocity", /https?:\/\/recruiting\.paylocity\.com\/recruiting\/jobs\/All\/[^"'\s<>)]+/i],
  ["workatastartup", /https?:\/\/www\.workatastartup\.com\/companies\/[a-z0-9_-]+/i],
  ["zohorecruit", /https?:\/\/[a-z0-9-]+\.zohorecruit\.[a-z.]+\/jobs\/[^"'\s<>)]*/i],
];
/** Hosts that serve job postings for a company: role URLs on these are accepted alongside the company's own site. */
export const ATS_HOSTS = /(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|rippling\.com|gem\.com|bamboohr\.com|breezy\.hr|recruitee\.com|personio\.(de|com)|smartrecruiters\.com|freshteam\.com|dover\.com|myworkdayjobs\.com|teamtailor\.com|hibob\.com|comeet\.(com|co)|polymer\.co|pinpointhq\.com|applytojob\.com|join\.com|paylocity\.com|workatastartup\.com|ycombinator\.com|kula\.ai|saashr\.com|zohorecruit\.[a-z.]+|jobvite\.com|icims\.com|welcometothejungle\.com|notion\.site)$/i;

export interface Candidate {
  type: string;
  board: string;
  /** Board id resembles the company name or domain. */
  named?: boolean;
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Every board referenced in a blob of page HTML and request URLs, deduped, in LINKS trust order, with boards
 * whose id resembles the company name or domain first (a careers page can also link vendors and other companies).
 */
export function findBoards(blob: string, name: string, website: string): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  for (const [type, re] of LINKS)
    for (const m of blob.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"))) {
      let board: string;
      if (type === "workday") {
        if (WORKDAY_SKIP.test(m[2])) continue;
        board = `${m[1].toLowerCase()}/${m[2]}`;
      } else {
        const raw = decodeURIComponent(m[1]).replace(/[?#].*$/, "").replace(/\.+$/, "");
        if (!raw || SKIP_BOARDS.has(raw.toLowerCase())) continue;
        board = type === "smartrecruiters" ? raw : raw.toLowerCase();
      }
      const key = `${type}:${board.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ type, board });
    }
  const host = new URL(website).host.replace(/^www\./, "");
  const marks = [norm(name), norm(host.split(".")[0])].filter((x) => x.length > 2);
  const like = (c: Candidate) => {
    const b = norm(c.board.split(/[./]/)[0]);
    return marks.some((k) => b.includes(k) || (b.length >= 4 && k.includes(b)));
  };
  for (const c of out) c.named = like(c);
  return [...out.filter((c) => c.named), ...out.filter((c) => !c.named)];
}

/** First hosted page of a board with no public API (for page extraction). */
export function findUnsupported(blob: string): { type: string; url: string } | null {
  for (const [type, re] of UNSUPPORTED) {
    const m = blob.match(re)?.[0];
    if (m && !/\/\/(www|app|support|help)\.teamtailor\.com/i.test(m) && !/\/\/www\.pinpointhq\.com/i.test(m)) return { type, url: m.replace(/[\\"';,]+$/, "") };
  }
  return null;
}
