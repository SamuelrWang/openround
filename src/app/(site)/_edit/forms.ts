/**
 * "Suggest an edit" links: the GitHub issue forms in .github/ISSUE_TEMPLATE/edit-*.yml with every field filled
 * in from the page, so a contributor changes values in place instead of editing YAML. Long fields are capped
 * to keep the URL well under GitHub's limit (~8 KB).
 */
import { issueUrl } from "@/config";
import { INVESTOR_LABEL, type InvestorProfile, type PersonProfile, type Startup } from "@/data";
import { money } from "@/design/ui-blocks";

const cap = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
const lines = (xs: (string | number | false | null | undefined)[], max = 15) => xs.filter(Boolean).slice(0, max).join("\n");
const valuation = (v: number | null, basis: string) => (v === null ? "" : `${money(v)} ${basis === "pre" ? "pre-money" : "post-money"}`);

export function startupEditUrl(s: Startup) {
  const l = s.links;
  return issueUrl("edit-startup.yml", {
    title: `Edit: ${s.name}`,
    page: `/s/${s.slug}`,
    name: s.name,
    one_liner: s.oneLiner,
    website: l.website,
    links: lines([l.careers, l.x, l.linkedin, l.github, l.instagram, l.youtube, ...l.other]),
    category: s.category.name,
    tags: s.tags.join(", "),
    founded: s.founded,
    hq: s.hq,
    about: cap(s.description.join("\n\n"), 1200),
    people: lines(s.people.map((p) => [p.name, p.role, p.linkedin || p.x].filter(Boolean).join(", "))),
    rounds: lines(
      s.rounds.map((r) => {
        const lead = r.participants.filter((p) => p.lead).map((p) => p.investor.name);
        const rest = r.participants.filter((p) => !p.lead).map((p) => p.investor.name);
        return [r.round, r.date, r.amount !== null ? money(r.amount) : "undisclosed", lead.length && `lead: ${lead.join(", ")}`, rest.length && `with: ${cap(rest.join(", "), 160)}`, valuation(r.valuation, r.basis)].filter(Boolean).join(" · ");
      }),
    ),
  });
}

export function investorEditUrl(p: InvestorProfile) {
  const t = p.thesis;
  const check = t && (t.checkMin !== null || t.checkMax !== null) ? `check ${[t.checkMin, t.checkMax].filter((x) => x !== null).map((x) => money(x!)).join("–")}` : "";
  return issueUrl("edit-investor.yml", {
    title: `Edit: ${p.investor.name}`,
    page: p.investor.href,
    name: p.investor.name,
    type: INVESTOR_LABEL[p.type],
    one_liner: p.oneLiner,
    website: p.links.website,
    links: lines([p.links.x, p.links.linkedin, p.links.youtube]),
    hq: p.hq,
    founded: p.founded,
    aum: p.aum !== null ? money(p.aum) : "",
    about: cap(p.description.join("\n\n"), 1200),
    thesis: t ? lines([t.stages.length && `stages: ${t.stages.join(", ")}`, check, t.sweetSpot && `sweet spot: ${t.sweetSpot}`, t.sectors.length && `sectors: ${t.sectors.join(", ")}`, t.geography && `geography: ${t.geography}`, t.leadStyle && `leads: ${t.leadStyle}`]) : "",
    funds: lines(p.funds.map((f) => [f.name, f.vintage, f.size !== null ? money(f.size) : "", f.focus].filter(Boolean).join(", "))),
    team: lines(p.team.map((m) => [m.person.name, m.role].filter(Boolean).join(", ")), 25),
  });
}

export function personEditUrl(p: PersonProfile) {
  return issueUrl("edit-person.yml", {
    title: `Edit: ${p.name}`,
    page: `/people/${p.slug}`,
    name: p.name,
    headline: p.headline,
    location: p.location,
    links: lines([p.links.website, p.links.x, p.links.linkedin, p.links.github]),
    companies: lines([...p.companies.map((c) => [c.startup.name, c.role, c.from, c.to].filter(Boolean).join(", ")), ...p.experience.map((e) => [e.org, e.role, e.from, e.to].filter(Boolean).join(", "))]),
    education: lines(p.education.map((e) => [e.school, e.degree, e.year].filter(Boolean).join(", "))),
    investing: lines([...p.affiliations.map((a) => [a.investor.name, a.role].filter(Boolean).join(", ")), ...p.deals.slice(0, 10).map((d) => `${d.startup.name}, ${d.round.round}`)], 20),
  });
}
