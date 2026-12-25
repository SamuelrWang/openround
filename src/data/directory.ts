/**
 * Compact rows for the investors and people directories (src/design/directory.tsx). Everything is computed from
 * rounds and accelerator alumni, never typed: rounds, leads, the categories a firm backs and its stage band.
 */
import { getInvestorProfiles, getPeople, kindLabel } from "./index";
import { displayHq } from "./places";
import type { ActivePerson, PersonMark, PersonRow } from "@/design/directory";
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

type Deal = PersonProfile["deals"][number];
type Co = Deal["startup"];
/** A startup's logo path, shortened (see PersonMark.logo): ".svg" when the file is /logos/startups/<slug>.svg. */
function shortLogo(path: string, slug: string) {
  const dir = "/logos/startups/";
  if (!path.startsWith(dir)) return path;
  const file = path.slice(dir.length);
  return file.startsWith(`${slug}.`) && !file.slice(slug.length + 1).includes("/") ? file.slice(slug.length) : file;
}
/** A startup mark, with only the keys it needs: name, slug, and the stored logo, else the monogram's colour slot. */
const mark = (x: { name: string; hue: PersonProfile["hue"]; logo: string | null; slug: string }): PersonMark => ({ name: x.name, ...(x.logo ? { logo: shortLogo(x.logo, x.slug) } : { hue: x.hue }), slug: x.slug });

/** Distinct startups backed, the best-funded first (so the marks shown are the ones a reader knows), one per name. */
function portfolioOf(p: PersonProfile) {
  const backed = new Map<string, Co>();
  for (const d of p.deals) if (!backed.has(d.startup.name)) backed.set(d.startup.name, d.startup);
  return [...backed.values()].sort((a, b) => (b.raised ?? 0) - (a.raised ?? 0) || a.name.localeCompare(b.name));
}

/**
 * One /people row, carrying only what the table shows, keys left out when empty: the row ships for all ~19k people
 * through /rows/people.json, so every key costs megabytes.
 */
function personRow(p: PersonProfile): PersonRow {
  const portfolio = portfolioOf(p);
  const latest = p.deals.reduce<Deal | null>((m, d) => (!m || d.round.date > m.round.date ? d : m), null);
  const cats = new Map<string, number>();
  for (const x of portfolio) cats.set(x.category.name, (cats.get(x.category.name) ?? 0) + 1);
  const focus = [...cats].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 2).map(([c]) => c);
  const firm = p.affiliations.find((a) => !a.to) ?? p.affiliations[0];
  const companies = new Map(p.companies.map((c) => [c.startup.slug, c]));
  // The startup shown for founders and operators: one they founded first, then the best-funded.
  const built = [...companies.values()].sort((a, b) => Number(b.founder) - Number(a.founder) || (b.startup.raised ?? 0) - (a.startup.raised ?? 0))[0]?.startup;
  const leads = p.deals.filter((d) => d.lead).length;
  return {
    id: p.slug,
    name: p.name,
    hue: p.hue,
    ...(p.headline ? { headline: p.headline } : {}),
    ...(p.companies.some((c) => c.founder) ? { founder: true } : {}),
    ...(p.deals.length > 0 || p.affiliations.length > 0 ? { investor: true } : {}),
    ...(p.companies.some((c) => !c.founder) ? { operator: true } : {}),
    ...(companies.size ? { companies: companies.size } : {}),
    ...(p.deals.length ? { deals: p.deals.length } : {}),
    ...(leads ? { leads } : {}),
    ...(portfolio.length ? { backed: portfolio.length, marks: portfolio.slice(0, 4).map(mark), focus } : {}),
    ...(latest ? { latest: { ...mark(latest.startup), round: latest.round.round, date: latest.round.date } } : {}),
    ...(built ? { built: { ...mark(built), category: built.category.name, ...(built.stage !== "Undisclosed" ? { stage: built.stage } : {}), ...(built.raised ? { raised: built.raised } : {}) } } : {}),
    ...(firm && !portfolio.length && !built ? { firm: { name: firm.investor.name, hue: firm.investor.hue, ...(firm.investor.logo ? { logo: firm.investor.logo } : {}), href: firm.investor.href } } : {}),
  };
}

export async function personRows() {
  const people: PersonProfile[] = await getPeople();
  return people
    .map(personRow)
    // Ranked by the Investments column, then Startups, so the default view reads as sorted by what it shows.
    .sort((a, b) => (b.deals ?? 0) - (a.deals ?? 0) || (b.companies ?? 0) - (a.companies ?? 0) || a.name.localeCompare(b.name));
}

/**
 * The people who joined the most rounds in the 12 months before the newest tracked round (anchored on the data, not
 * the clock, so every render agrees), with the startups behind those rounds, newest first.
 */
export async function activePeople(n = 6): Promise<ActivePerson[]> {
  const people: PersonProfile[] = await getPeople();
  const newest = people.reduce((m, p) => p.deals.reduce((x, d) => (d.round.date > x ? d.round.date : x), m), "");
  if (!newest) return [];
  const since = `${Number(newest.slice(0, 4)) - 1}${newest.slice(4, 7)}`;
  return people
    .map((p) => ({ p, recent: p.deals.filter((d) => d.round.date.length >= 7 && d.round.date.slice(0, 7) > since).sort((a, b) => b.round.date.localeCompare(a.round.date)) }))
    .filter((x) => x.recent.length > 0)
    .sort((a, b) => b.recent.length - a.recent.length || b.p.deals.length - a.p.deals.length || a.p.name.localeCompare(b.p.name))
    .slice(0, n)
    .map(({ p, recent }) => ({ id: p.slug, name: p.name, hue: p.hue, headline: p.headline, rounds: recent.length, marks: [...new Map(recent.map((d) => [d.startup.name, d.startup])).values()].slice(0, 4).map(mark) }));
}
