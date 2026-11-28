/**
 * Server side of saved items: turn stored ids into what the profile shows, from the same data the pages
 * read. A renamed startup resolves through data/redirects.yaml (the answer carries the new slug, and the
 * browser moves the entry); a role no longer open reads "closed"; anything not found reads "gone".
 */
import { getInvestor, getStartup, getStore, INVESTOR_LABEL, redirectFor } from "@/data";
import type { ResolvedSaved, SavedKind } from "./types";

type Store = Awaited<ReturnType<typeof getStore>>;
type RoleHit = { startup: string; name: string; role: Store["roles"][number]["roles"][number] };
let built: { store: Store; byUrl: Map<string, RoleHit[]> } | null = null;

/** Every role ever tracked (open and closed), by posting URL; one board can sit in several startups' files. Rebuilt when the data is. */
async function roles() {
  const store = await getStore();
  if (built?.store !== store) {
    const names = new Map(store.startups.map((s) => [s.id, s.name]));
    const byUrl = new Map<string, RoleHit[]>();
    for (const file of store.roles)
      for (const role of file.roles) {
        const hits = byUrl.get(role.url) ?? [];
        hits.push({ startup: file.startup, name: names.get(file.startup) ?? "", role });
        byUrl.set(role.url, hits);
      }
    for (const hits of byUrl.values()) hits.sort((a, b) => Number(b.role.status === "open") - Number(a.role.status === "open"));
    built = { store, byUrl };
  }
  return built.byUrl;
}

async function startupOf(id: string) {
  const direct = await getStartup(id);
  if (direct) return direct;
  const to = await redirectFor(id);
  return to ? getStartup(to) : undefined;
}

/** `startup`: for a role, the startup it was saved from (slug or name), to pick the right file when several carry the posting. */
export async function resolveSaved(kind: SavedKind, id: string, startup?: string): Promise<ResolvedSaved> {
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
  const hits = (await roles()).get(id) ?? [];
  const hit = hits.find((h) => startup && (h.startup === startup || h.name === startup)) ?? hits[0];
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
