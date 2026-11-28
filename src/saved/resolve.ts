/**
 * Server side of saved items: turn stored ids into what the profile shows, from the same data the pages
 * read. A renamed startup resolves through data/redirects.yaml (the answer carries the new slug, and the
 * browser moves the entry); a role no longer open reads "closed"; anything not found reads "gone".
 */
import { getInvestor, getStartup, getStore, INVESTOR_LABEL, redirectFor } from "@/data";
import type { ResolvedSaved, SavedKind } from "./types";

type RoleDoc = Awaited<ReturnType<typeof getStore>>["roles"][number]["roles"][number];
let roleIndex: Promise<Map<string, { startup: string; role: RoleDoc }>> | null = null;

/** Every role ever tracked (open and closed), by posting URL. */
function roles() {
  roleIndex ??= getStore().then((store) => {
    const m = new Map<string, { startup: string; role: RoleDoc }>();
    for (const file of store.roles) for (const role of file.roles) if (!m.has(role.url) || role.status === "open") m.set(role.url, { startup: file.startup, role });
    return m;
  });
  return roleIndex;
}

async function startupOf(id: string) {
  const direct = await getStartup(id);
  if (direct) return direct;
  const to = await redirectFor(id);
  return to ? getStartup(to) : undefined;
}

export async function resolveSaved(kind: SavedKind, id: string): Promise<ResolvedSaved> {
  if (kind === "startup") {
    const s = await startupOf(id);
    if (!s) return { kind, id, state: "gone" };
    return { kind, id, state: "live", slug: s.slug, name: s.name, hue: s.hue, logo: s.logo, sub: s.oneLiner, stage: s.tier === "tracked" ? s.stage : "" };
  }
  if (kind === "investor") {
    const p = await getInvestor(id);
    if (!p) return { kind, id, state: "gone" };
    const i = p.investor;
    return { kind, id, state: "live", slug: i.slug, name: i.name, hue: i.hue, logo: i.logo, sub: p.oneLiner || INVESTOR_LABEL[p.type], face: i.type === "person" };
  }
  const hit = (await roles()).get(id);
  if (!hit) return { kind, id, state: "gone" };
  const s = await startupOf(hit.startup);
  const r = hit.role;
  return {
    kind,
    id,
    state: r.status === "open" ? "live" : "closed",
    title: r.title,
    team: (r.team ?? "").replace(/ Department$/, ""),
    location: r.location ?? "",
    remote: r.remote,
    url: r.url,
    firstSeen: r.first_seen,
    startup: s ? { slug: s.slug, name: s.name, hue: s.hue, logo: s.logo } : null,
  };
}
