/**
 * Compact rows for the investors and people directories (src/design/directory.tsx). Everything is computed from
 * rounds and accelerator alumni, never typed: rounds, leads, the categories a firm backs and its stage band.
 */
import { getInvestorProfiles, getPeople, kindLabel } from "./index";
import { displayHq } from "./places";
import type { InvestorProfile, InvestorType, PersonProfile } from "./types";

const KIND: Record<InvestorType, "VC" | "Corporate" | "Accelerators" | "Angels" | "Family offices" | "Other"> = {
  vc: "VC",
  cvc: "Corporate",
  accelerator: "Accelerators",
  incubator: "Accelerators",
  studio: "Accelerators",
  "angel-syndicate": "Angels",
  "family-office": "Family offices",
  other: "Other",
};

const BANDS = ["Pre-seed", "Seed", "Series A", "Series B", "Series C", "Series D+"] as const;
function band(round: string) {
  const i = (BANDS as readonly string[]).indexOf(round);
  if (i >= 0) return i;
  return /^Series [D-Z]$|^Growth$/.test(round) ? 5 : -1;
}

/** The stages that make up at least 15% of a firm's priced rounds, as a range: "Seed – Series B". */
function stageBand(p: InvestorProfile) {
  const counts = new Array<number>(BANDS.length).fill(0);
  for (const d of p.deals) {
    const i = band(d.round.round);
    if (i >= 0) counts[i]++;
  }
  const total = counts.reduce((a, n) => a + n, 0);
  const on = counts.map((n, i) => (total && n / total >= 0.15 ? i : -1)).filter((i) => i >= 0);
  if (!on.length) return { stages: "", stageKey: 99 };
  const lo = on[0];
  const hi = on[on.length - 1];
  return { stages: lo === hi ? BANDS[lo] : `${BANDS[lo]} – ${BANDS[hi]}`, stageKey: lo };
}

export async function firmRows() {
  const profiles = await getInvestorProfiles();
  // A firm's sectors are listed by how far above the market average it leans (counts shown stay raw), so a broad
  // category everyone backs (Enterprise Software) doesn't top every row. Small slices (<10%, or 1 startup) go last.
  const global = new Map<string, number>();
  for (const p of profiles) for (const m of p.categoryMix) global.set(m.category.slug, (global.get(m.category.slug) ?? 0) + m.count);
  const all = [...global.values()].reduce((a, n) => a + n, 0) || 1;
  const lean = (mix: InvestorProfile["categoryMix"]) => {
    const total = mix.reduce((a, m) => a + m.count, 0);
    const score = (m: InvestorProfile["categoryMix"][number]) => (m.count >= Math.max(2, total * 0.1) ? m.count / total / ((global.get(m.category.slug) ?? 1) / all) : 0);
    return [...mix].sort((a, b) => score(b) - score(a) || b.count - a.count).map((m) => [m.category.slug, m.count] as [string, number]);
  };
  return profiles
    .map((p) => ({
      id: p.investor.slug,
      name: p.investor.name,
      hue: p.investor.hue,
      logo: p.investor.logo,
      href: p.investor.href,
      kind: KIND[p.type],
      sub: [kindLabel(p.type), p.hq && displayHq(p.hq)].filter(Boolean).join(" · "),
      rounds: p.deals.length,
      leads: p.deals.filter((d) => d.lead).length,
      mix: lean(p.categoryMix),
      ...stageBand(p),
    }))
    .sort((a, b) => b.rounds - a.rounds || b.mix.reduce((n, [, v]) => n + v, 0) - a.mix.reduce((n, [, v]) => n + v, 0) || a.name.localeCompare(b.name));
}

export async function personRows() {
  const people: PersonProfile[] = await getPeople();
  return people
    .map((p) => ({
      id: p.slug,
      name: p.name,
      hue: p.hue,
      href: `/people/${p.slug}`,
      headline: p.headline,
      founder: p.companies.some((c) => c.founder),
      investor: p.deals.length > 0 || p.affiliations.length > 0,
      operator: p.companies.some((c) => !c.founder),
      companies: new Set(p.companies.map((c) => c.startup.slug)).size,
      deals: p.deals.length,
    }))
    // Ranked by the Investments column, then Startups, so the default view reads as sorted by what it shows.
    .sort((a, b) => b.deals - a.deals || b.companies - a.companies || a.name.localeCompare(b.name));
}
