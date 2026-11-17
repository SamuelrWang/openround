/**
 * npm run collect:roles [-- --only <startup id>]
 * Reads each startup's public ATS board (Greenhouse, Lever, Ashby; set `ats` in its YAML) and writes
 * data/roles/<id>.yaml: new roles get first_seen, listed roles get last_seen = today, roles gone from
 * the board become closed (never deleted). Machine-written; do not hand-edit.
 */
import { loadStore } from "../../src/data/store";
import type { RolesDoc } from "../../src/data/files";
import { arg, getJson } from "../lib/http";
import { clean, today, writeRoles } from "../lib/yaml";

interface Job {
  id: string;
  title: string;
  team: string;
  location: string;
  remote: boolean;
  url: string;
}

const BOARDS: Record<string, (board: string) => Promise<Job[] | null>> = {
  async greenhouse(b) {
    const d = await getJson<{ jobs: { id: number; title: string; absolute_url: string; location?: { name?: string }; departments?: { name: string }[] }[] }>(`https://boards-api.greenhouse.io/v1/boards/${b}/jobs?content=true`);
    return d?.jobs.map((j) => ({ id: String(j.id), title: j.title, team: j.departments?.[0]?.name ?? "", location: j.location?.name ?? "", remote: /remote/i.test(j.location?.name ?? ""), url: j.absolute_url })) ?? null;
  },
  async lever(b) {
    const d = await getJson<{ id: string; text: string; hostedUrl: string; workplaceType?: string; categories?: { team?: string; location?: string } }[]>(`https://api.lever.co/v0/postings/${b}?mode=json`);
    return d?.map((j) => ({ id: j.id, title: j.text, team: j.categories?.team ?? "", location: j.categories?.location ?? "", remote: j.workplaceType === "remote" || /remote/i.test(j.categories?.location ?? ""), url: j.hostedUrl })) ?? null;
  },
  async ashby(b) {
    const d = await getJson<{ jobs: { id: string; title: string; department?: string; team?: string; location?: string; isRemote?: boolean; jobUrl: string; isListed?: boolean }[] }>(`https://api.ashbyhq.com/posting-api/job-board/${b}`);
    return d?.jobs.filter((j) => j.isListed !== false).map((j) => ({ id: j.id, title: j.title, team: j.department || j.team || "", location: j.location ?? "", remote: Boolean(j.isRemote), url: j.jobUrl })) ?? null;
  },
};

const only = arg("only");
const { store, errors } = loadStore();
if (errors.length) throw new Error("data/ has errors; run npm run data:check first");
const now = today();

for (const s of store.startups) {
  if (only && s.id !== only) continue;
  const fetcher = s.ats && BOARDS[s.ats.type];
  if (!s.ats || !fetcher) continue;
  const jobs = await fetcher(s.ats.board);
  if (!jobs) {
    console.warn(`${s.id}: board ${s.ats.type}/${s.ats.board} unavailable, roles left unchanged`);
    continue;
  }
  const prev = store.roles.find((r) => r.startup === s.id)?.roles ?? [];
  const byId = new Map(prev.map((r) => [r.id, r]));
  const live = new Set<string>();
  let added = 0;
  for (const j of jobs) {
    const id = `${s.ats.type}:${s.ats.board}:${j.id}`.toLowerCase();
    live.add(id);
    const old = byId.get(id);
    if (!old) added++;
    byId.set(id, clean({ id, title: j.title, team: j.team, location: j.location, remote: j.remote, url: j.url, first_seen: old?.first_seen ?? now, last_seen: now, status: "open" as const }));
  }
  let closed = 0;
  for (const [id, r] of byId)
    if (!live.has(id) && r.status === "open") {
      byId.set(id, { ...r, status: "closed" });
      closed++;
    }
  const doc: RolesDoc = { startup: s.id, board: `${s.ats.type}:${s.ats.board}`, checked: now, roles: [...byId.values()].sort((a, b) => a.id.localeCompare(b.id)) };
  writeRoles(doc);
  console.log(`${s.id}: ${jobs.length} open (${added} new, ${closed} closed)`);
}
