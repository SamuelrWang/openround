/**
 * Compact rows for lists a page ships only the start of (src/design: CategoryExplorer, RoleTracker, the
 * directories). The page embeds the first rows plus counts; the full list is served by a route handler under
 * /rows/ that builds the same rows here, so both halves always agree.
 */
import { needsInfo, startupsIn } from "./index";
import { displayHq } from "./places";
import { regionOf } from "./regions";
import type { Startup } from "./types";
import { month } from "@/design/dates";
import type { StartupRow } from "@/design/tracker-table";
import type { RoleFacets, RoleRow } from "@/design/role-tracker";

/** Rows a page embeds for a list's default view: the largest page size (list-state SIZES). */
export const FIRST_ROWS = 50;

const tally = (keys: string[]) => {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m];
};

/** A category's active startups as CategoryExplorer rows, ranked. */
export async function categoryRows(slug: string): Promise<StartupRow[]> {
  return (await startupsIn(slug)).active.map((s) => ({ id: s.slug, name: s.name, hue: s.hue, logo: s.logo, hq: displayHq(s.hq), region: regionOf(s.hq), tags: s.tags.join(" "), oneLiner: s.oneLiner, tier: s.tier, needsInfo: needsInfo(s), stage: s.stage, valuation: s.valuation, raised: s.raised, href: `/s/${s.slug}` }));
}

/** CategoryExplorer's unfiltered chip counts. */
export function categoryCounts(rows: StartupRow[]) {
  return { stage: tally(rows.map((r) => (r.tier === "tracked" ? r.stage : "Undisclosed"))), region: tally(rows.map((r) => r.region ?? "Unknown")) };
}

/** A startup's open roles as RoleTracker rows, newest first. */
export function roleRows(s: Startup): RoleRow[] {
  return s.roles.map((r) => ({ title: r.title, team: r.team, location: r.location, remote: r.remote, url: r.url, seen: month(r.firstSeen), category: r.category, locations: r.locations }));
}

/** RoleTracker's function and location options with counts, over every role. */
export function roleFacets(rows: RoleRow[]): RoleFacets {
  return { category: tally(rows.map((r) => r.category)), location: tally(rows.flatMap((r) => r.locations)) };
}

/** InvestorExplorer's unfiltered sector chip counts: firms that backed at least one startup there. */
export function sectorCounts(rows: { mix: [string, number][] }[]) {
  return tally(rows.flatMap((r) => r.mix.map(([c]) => c)));
}
