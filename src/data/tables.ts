/** Flattens the YAML store into the relational sheets used by the exports (xlsx, CSV). */
import { emptyTables, type Row, type Tables } from "./schema";
import type { SourceDoc } from "./files";
import type { Store } from "./store";

const s = (v: unknown) => (v === undefined || v === null ? "" : String(v));
const yn = (b: boolean) => (b ? "y" : "n");

export function toTables(store: Store): Tables {
  const t = emptyTables();
  const addSource = (id: string, d: SourceDoc) => t.Sources.push({ id, url: d.url, title: d.title, publisher: s(d.publisher), kind: d.kind, published: s(d.published), retrieved: d.retrieved });

  t.Categories = store.categories.map((c) => ({ ...c }));
  for (const i of store.investors) {
    const src = (k: string) => `investor:${i.id}:${k}`;
    for (const [k, d] of Object.entries(i.sources)) addSource(src(k), d);
    t.Investors.push({ id: i.id, name: i.name, type: i.type, hq: s(i.hq), founded: s(i.founded), aum_usd_m: s(i.aum_usd_m), website: s(i.links.website), x: s(i.links.x), linkedin: s(i.links.linkedin), source_id: src(i.source), confidence: i.confidence });
    i.funds.forEach((f) => t.Funds.push({ id: `${i.id}:${f.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, investor_id: i.id, name: f.name, vintage: s(f.vintage), size_usd_m: s(f.size_usd_m), source_id: src(f.source), confidence: f.confidence }));
  }
  for (const p of store.people) {
    const src = (k: string) => `person:${p.id}:${k}`;
    for (const [k, d] of Object.entries(p.sources)) addSource(src(k), d);
    t.People.push({ id: p.id, name: p.name, headline: p.headline, location: s(p.location), website: s(p.links.website), x: s(p.links.x), linkedin: s(p.links.linkedin), github: s(p.links.github), source_id: src(p.source), confidence: p.confidence });
    p.affiliations.forEach((a) => t.Affiliations.push({ id: `${p.id}:${a.investor}`, person_id: p.id, investor_id: a.investor, role: a.role, from: s(a.from), to: s(a.to), source_id: src(a.source), confidence: a.confidence }));
  }
  for (const d of store.startups) {
    const src = (k: string) => `${d.id}:${k}`;
    for (const [k, v] of Object.entries(d.sources)) addSource(src(k), v);
    t.Startups.push({
      id: d.id, tier: d.tier, name: d.name, legal_name: s(d.legal_name), one_liner: d.one_liner, description: s(d.description), primary_category: d.category, tags: d.tags.join(", "),
      founded: s(d.founded), hq: s(d.hq), stage: s(d.stage), status: d.status ?? "active", exit_date: s(d.exit?.date), exit_note: s(d.exit?.note), valuation_usd_m: s(d.valuation_usd_m), total_raised_usd_m: s(d.total_raised_usd_m),
      website: d.links.website, x: s(d.links.x), linkedin: s(d.links.linkedin), instagram: s(d.links.instagram), github: s(d.links.github), youtube: s(d.links.youtube),
      other_socials: (d.links.other ?? []).join(", "), careers_url: s(d.links.careers), ats_type: s(d.ats?.type), ats_board: s(d.ats?.board), news_query: s(d.news_query),
      last_verified: d.last_verified, source_id: src(d.source), confidence: d.confidence,
    });
    d.people.forEach((p) => t.Team.push({ id: `${d.id}:${p.person}`, startup_id: d.id, person_id: p.person, role: p.role, founder: yn(p.founder), source_id: src(p.source), confidence: p.confidence }));
    for (const r of d.rounds) {
      const id = `${d.id}:${r.round.toLowerCase().replace(/\s+/g, "-")}:${r.date}`;
      t.Rounds.push({ id, startup_id: d.id, round: r.round, date: r.date, amount_usd_m: s(r.amount_usd_m), valuation_usd_m: s(r.valuation_usd_m), valuation_basis: s(r.valuation_basis), source_id: src(r.source), confidence: r.confidence });
      for (const [list, lead] of [[r.leads, true], [r.investors, false]] as const)
        for (const inv of list) t.RoundParticipants.push({ id: `${id}:${inv}`, round_id: id, investor_id: inv, lead: yn(lead), source_id: src(r.source), confidence: r.confidence });
    }
    d.programs.forEach((p) => t.Programs.push({ id: `${d.id}:${p.program}:${s(p.batch).toLowerCase()}`, startup_id: d.id, investor_id: p.program, batch: s(p.batch), year: s(p.year), source_id: src(p.source), confidence: p.confidence }));
    d.headcount.forEach((h) => t.Headcount.push({ id: `${d.id}:${h.date}`, startup_id: d.id, date: h.date, count: String(h.count), source_id: src(h.source), confidence: h.confidence }));
    d.press.forEach((n, i) => t.News.push({ id: `${d.id}:press:${i + 1}`, startup_id: d.id, date: n.date, headline: n.headline, outlet: s(n.outlet), url: n.url, type: n.type, retrieved: n.retrieved }));
  }
  for (const n of store.news) n.items.forEach((x) => t.News.push({ id: `${n.startup}:${x.id}`, startup_id: n.startup, date: x.date, headline: x.headline, outlet: s(x.outlet), url: x.url, type: "news", retrieved: x.retrieved }));
  for (const r of store.roles) r.roles.forEach((x) => t.Roles.push({ id: `${r.startup}:${x.id}`, startup_id: r.startup, title: x.title, team: s(x.team), location: s(x.location), remote: yn(x.remote), url: x.url, first_seen: x.first_seen, last_seen: x.last_seen, status: x.status }));
  for (const l of store.leads) l.items.forEach((x) => t.Leads.push({ id: `${l.startup}:${x.id}`, startup_id: l.startup, kind: x.kind, title: x.title, url: x.url, details: s(x.details), found: x.found, status: x.status }));
  return t;
}

export function toCsv(rows: Row[], cols: string[]) {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c] ?? "")).join(","))].join("\n") + "\n";
}
