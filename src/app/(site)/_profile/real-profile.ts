/**
 * A real contributor's profile: who they are from their public GitHub profile, what they did from the
 * leaderboard (merged PRs, credited to issue authors for processor PRs; see src/data/contributors-source.ts).
 * No sign-in: everything here is public. Null when the login has no counted contribution.
 */
import { getInvestor, getPerson, getStartup } from "@/data";
import { getContributor, getGitHubUser } from "@/data/contributors-source";
import type { ProfileInfo, ProfileRecent, ProfileStats } from "./public-profile";

async function entity(path: string, added: boolean): Promise<Omit<ProfileRecent, "date"> | null> {
  const m = /^data\/(startups|investors|people)\/([^/]+)\.yaml$/.exec(path);
  if (!m) return null;
  const kind = added ? "Added" : "Fixed";
  if (m[1] === "startups") {
    const s = await getStartup(m[2]);
    return s ? { name: s.name, href: `/s/${s.slug}`, hue: s.hue, logo: s.logo, sub: `${added ? "New startup" : "Startup"} · ${s.category.name}`, kind } : null;
  }
  if (m[1] === "investors") {
    const i = await getInvestor(m[2]);
    return i ? { name: i.investor.name, href: i.investor.href, hue: i.investor.hue, logo: i.investor.logo, sub: added ? "New investor" : "Investor", kind } : null;
  }
  const p = await getPerson(m[2]);
  return p ? { name: p.name, href: `/people/${p.slug}`, hue: p.hue, sub: added ? "New person" : "Person", kind } : null;
}

export async function realProfile(login: string): Promise<{ info: ProfileInfo; data: { stats: ProfileStats; recent: ProfileRecent[] } } | null> {
  const c = await getContributor(login);
  if (!c || c.source === "demo" || !c.row.login) return null;
  const gh = await getGitHubUser(c.row.login);

  // One line per file touched, newest first, skipping files that no longer exist (renamed or removed).
  const recent: ProfileRecent[] = [];
  const seen = new Set<string>();
  const categories = new Map<string, number>();
  for (const item of c.recent) {
    for (const f of item.files) {
      if (seen.has(f.path)) continue;
      seen.add(f.path);
      const e = await entity(f.path, f.status === "added");
      if (!e) continue;
      if (e.href.startsWith("/s/")) {
        const s = await getStartup(e.href.slice(3));
        if (s) categories.set(s.category.slug, (categories.get(s.category.slug) ?? 0) + 1);
      }
      if (recent.length < 8) recent.push({ ...e, date: item.date.slice(0, 10) });
    }
  }

  const info: ProfileInfo = {
    handle: c.row.login,
    name: gh?.name || c.row.login,
    hue: "well",
    avatar: gh?.avatar ?? c.row.avatar,
    location: gh?.location,
    bio: gh?.bio,
    joined: gh?.joined,
    links: { github: gh?.url ?? `https://github.com/${c.row.login}`, website: gh?.blog ?? undefined, x: gh?.x ?? undefined },
    focus: [...categories.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([slug]) => slug),
  };
  const stats: ProfileStats = {
    rank: c.rank,
    of: c.of,
    score: c.row.score,
    foot: [
      { value: String(c.row.contributions), label: c.source === "git" ? "Commits" : "Merged PRs" },
      { value: String(c.row.startupsAdded), label: "Startups added" },
      { value: String(c.row.filesEdited), label: "Files fixed" },
    ],
  };
  return { info, data: { stats, recent } };
}
