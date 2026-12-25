"use client";

/**
 * Directory tables for the investors and people indexes. Same mechanics as CategoryExplorer (the page embeds the
 * first rows; a search, filter, sort or later page loads every row once and filters in the browser; every choice
 * in the URL), different shape: a ranked leaderboard of firms
 * filtered by type and by the categories they actually back (computed from rounds), and a people list filtered
 * by role.
 */
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { SearchX } from "lucide-react";
import { CellBlank, DataTable, FilterField, Segmented, sortRows, ToggleChips, type Column, type Sort } from "./interactive";
import { Pager, RowsState, useFullRows, useListState } from "./list-state";
import s from "./surfaces.module.css";
import Link from "next/link";
import { month } from "./dates";
import { money } from "./money";
import { AvatarStack, Button, cx, EmptyState, Identity, Logo, Stack, Text, type Hue } from "./ui";

export const FIRM_KINDS = ["All", "VC", "Corporate", "Accelerators", "Angels", "Family offices", "Other"] as const;
export type FirmKind = Exclude<(typeof FIRM_KINDS)[number], "All">;

export interface FirmRow {
  id: string;
  name: string;
  hue: Hue;
  logo?: string | null;
  href: string;
  kind: FirmKind;
  /** Type label shown under the name, e.g. "Venture fund · San Francisco". */
  sub: string;
  rounds: number;
  leads: number;
  /** Startups backed (rounds + accelerator alumni) per category slug, the firm's strongest lean first. */
  mix: [string, number][];
  /** Stage band from rounds, e.g. "Seed – Series B"; "" when none. */
  stages: string;
  /** Lowest stage in the band, for sorting. */
  stageKey: number;
}

/** A company or firm mark: name, colour slot, stored logo and where it links. */
export interface Mark {
  name: string;
  hue: Hue;
  logo: string | null;
  href: string;
}

export interface PersonRow {
  id: string;
  name: string;
  hue: Hue;
  href: string;
  headline: string;
  founder: boolean;
  investor: boolean;
  operator: boolean;
  companies: number;
  deals: number;
  leads: number;
  /** Distinct startups backed. */
  backed: number;
  /** Up to five startups backed, best-funded first. */
  portfolio: Mark[];
  /** Rounds joined in the 12 months before the newest tracked round, and the startups behind them. */
  recent: number;
  recentMarks: Mark[];
  latest: (Mark & { round: string; date: string }) | null;
  /** Top two categories by startups backed. */
  focus: string[];
  firm: Mark | null;
  /** Startups founded or worked at, founded first. */
  built: (Mark & { role: string; founder: boolean; category: string; stage: string; raised: number | null })[];
}

/** Layouts of the people list, picked by `?view=` while Samuel chooses one (design review, 2026-12-25). */
export const PEOPLE_VIEWS = ["plain", "rich", "cards", "active"] as const;
export type PeopleView = (typeof PEOPLE_VIEWS)[number];

function Paged<R extends { id: string }>({ label, columns, rows, rank, total, state, rowHref, noun, onClear, pending }: { label: string; columns: Column<R>[]; rows: R[]; /** The order `rows` arrive in, marked on its column until the reader picks a sort. */ rank: NonNullable<Sort>; /** Rows in all, when `rows` is only the first page of the default view. */ total?: number; state: ReturnType<typeof useListState>; rowHref: (r: R) => string; noun: string; onClear: () => void; /** Shown instead of rows while every row loads. */ pending?: ReactNode }) {
  const { sort, setSort, size, setSize, page, setPage } = state;
  const sorted = useMemo(() => sortRows(rows, columns, sort), [rows, columns, sort]);
  const all = total ?? sorted.length;
  const per = Number(size);
  const pages = Math.max(1, Math.ceil(all / per));
  const current = Math.min(page, pages);
  return (
    <DataTable
      label={label}
      columns={columns}
      rows={pending ? [] : sorted.slice((current - 1) * per, current * per)}
      free
      manual
      sort={sort ?? rank}
      onSort={(v) => {
        setSort(v);
        setPage(1);
      }}
      rowHref={rowHref}
      empty={pending ?? <EmptyState icon={SearchX} title={`No ${noun} match`} action={<Button size="sm" onClick={onClear}>Clear filters</Button>} />}
      footer={<Pager total={all} per={per} page={current} pages={pages} size={size} onSize={(v) => { setSize(v); setPage(1); }} onPage={setPage} />}
    />
  );
}

/** The default view (no search, filter or sort, within the embedded rows) needs no fetch. */
const inFirst = (state: ReturnType<typeof useListState>, first: number) => !state.q.trim() && !state.sort && state.page * Number(state.size) <= first;

const words = (q: string) => q.trim().toLowerCase().split(/\s+/).filter(Boolean);
const count = (n: number) => (n ? n.toLocaleString("en-US") : <CellBlank />);

/**
 * Investors ranked by tracked rounds. Type is a segmented bar; sectors are the startup categories, counted from
 * what each firm actually backed. Picking sectors re-ranks by startups backed in them, and the Backs column puts
 * those sectors first.
 */
export function InvestorExplorer({ first, total, src, sectors, categories, label }: { first: FirmRow[]; total: number; src: string; /** Firms per sector over every row (the unfiltered chip counts). */ sectors: [string, number][]; categories: { slug: string; name: string }[]; label: string }) {
  const name = useMemo(() => new Map(categories.map((c) => [c.slug, c.name])), [categories]);
  const sp = useSearchParams();
  const [kind, setKind] = useState<(typeof FIRM_KINDS)[number]>(() => ((FIRM_KINDS as readonly string[]).includes(sp.get("type") ?? "") ? (sp.get("type") as (typeof FIRM_KINDS)[number]) : "All"));
  const [sector, setSector] = useState<string[]>(() => (sp.get("sector") ?? "").split(",").filter((x) => name.has(x)));
  const state = useListState({ type: kind === "All" ? "" : kind, sector: sector.join(",") });
  const { q, setQ, setPage } = state;
  const plain = inFirst(state, first.length) && kind === "All" && !sector.length;
  const full = useFullRows<FirmRow>(src, !plain);
  const rows = full.rows ?? first;

  const inSector = useCallback((r: FirmRow) => sector.reduce((n, c) => n + (r.mix.find(([x]) => x === c)?.[1] ?? 0), 0), [sector]);
  const columns = useMemo<Column<FirmRow>[]>(
    () => [
      { key: "name", label: "Firm", sort: (r) => r.name, render: (r) => <Identity name={r.name} hue={r.hue} logo={r.logo} sub={r.sub} size="sm" href={r.href} /> },
      {
        key: "backs",
        label: sector.length ? "In these sectors" : "Leans toward",
        sort: sector.length ? inSector : undefined,
        clip: true,
        // On phones only the chosen sectors earn a line; the unlabelled lean would read as noise.
        phone: sector.length ? "line" : "hide",
        render: (r) => {
          const top = [...r.mix.filter(([c]) => sector.includes(c)), ...r.mix.filter(([c]) => !sector.includes(c))].slice(0, 2);
          return top.length ? <Text tone="text2">{top.map(([c, n]) => `${name.get(c)} ${n}`).join(" · ")}</Text> : null;
        },
      },
      { key: "stages", label: "Stages", sort: (r) => (r.stages ? r.stageKey : 99), render: (r) => (r.stages ? <Text tone="text2">{r.stages}</Text> : null) },
      { key: "rounds", label: "Rounds", numeric: true, strong: true, sort: (r) => r.rounds, render: (r) => count(r.rounds) },
      { key: "leads", label: "Led", numeric: true, muted: true, sort: (r) => r.leads, render: (r) => count(r.leads) },
    ],
    [sector, name, inSector],
  );

  const matches = (r: FirmRow) => words(q).every((w) => r.name.toLowerCase().includes(w) || r.sub.toLowerCase().includes(w));
  const ofKind = (r: FirmRow) => kind === "All" || r.kind === kind;
  // Sector chips count firms that backed at least one startup there, with the other filters applied.
  const sectorCounts = useMemo(() => {
    if (!full.rows) return new Map(sectors);
    const m = new Map<string, number>();
    for (const r of rows) if (matches(r) && ofKind(r)) for (const [c] of r.mix) m.set(c, (m.get(c) ?? 0) + 1);
    return m;
  }, [full.rows, sectors, rows, q, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const filtered = useMemo(() => {
    const out = rows.filter((r) => matches(r) && ofKind(r) && (!sector.length || inSector(r) > 0));
    return sector.length ? out.sort((a, c) => inSector(c) - inSector(a) || c.rounds - a.rounds) : out;
  }, [rows, q, kind, sector]); // eslint-disable-line react-hooks/exhaustive-deps

  const clear = () => {
    setQ("");
    setKind("All");
    setSector([]);
    setPage(1);
  };
  return (
    <>
      <div className={cx(s.cardBar)} onPointerEnter={full.prefetch} onFocus={full.prefetch}>
        <Segmented label="Investor type" options={FIRM_KINDS} value={kind} onChange={(v) => { setKind(v); setPage(1); }} />
        <FilterField value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={`Search ${total.toLocaleString("en-US")} investors`} />
      </div>
      <div className={cx(s.cardBar)}>
        <ToggleChips
          label="Backs"
          max={10}
          selected={sector}
          onChange={(v) => { setSector(v); setPage(1); }}
          options={categories.filter((c) => sectorCounts.get(c.slug) || sector.includes(c.slug)).sort((a, c) => (sectorCounts.get(c.slug) ?? 0) - (sectorCounts.get(a.slug) ?? 0)).map((c) => ({ value: c.slug, label: c.name, count: sectorCounts.get(c.slug) ?? 0 }))}
        />
      </div>
      <Paged label={label} columns={columns} rows={filtered} rank={sector.length ? { key: "backs", dir: "desc" } : { key: "rounds", dir: "desc" }} total={full.rows ? undefined : total} pending={!plain && !full.rows ? <RowsState failed={full.failed} retry={full.retry} noun="investors" /> : undefined} state={state} rowHref={(r) => r.href} noun="investors" onClear={clear} />
    </>
  );
}

export const PERSON_ROLES = ["All", "Founders", "Investors", "Operators"] as const;
const byStartups = (role: (typeof PERSON_ROLES)[number]) => role === "Founders" || role === "Operators";
const PERSON_NAME: Column<PersonRow> = { key: "name", label: "Person", sort: (r) => r.name, render: (r) => <Identity name={r.name} hue={r.hue} sub={r.headline || undefined} size="sm" href={r.href} face /> };
const personCount = (key: "companies" | "deals" | "leads", label: string, lead: boolean): Column<PersonRow> => ({ key, label, numeric: true, strong: lead, muted: !lead, sort: (r) => r[key], render: (r) => count(r[key]) });
/** The number the list ranks by sits next to the name; the other (often blank: most angels founded nothing tracked) goes last. */
const PERSON_COLUMNS = {
  startups: [PERSON_NAME, personCount("companies", "Startups", true), personCount("deals", "Investments", false)],
  deals: [PERSON_NAME, personCount("deals", "Investments", true), personCount("companies", "Startups", false)],
};

/** "Scale AI, Rippling +56": the first names of a run of startups, then how many more. */
const names = (marks: Mark[], total: number, show = 2) => `${marks.slice(0, show).map((m) => m.name).join(", ")}${total > show ? ` +${total - show}` : ""}`;
/** "Robotics · Series B · $1.1B raised" from a company's own facts; blanks are left out. */
const companyFacts = (c: PersonRow["built"][number]) => [c.category, c.stage !== "Undisclosed" ? c.stage : "", c.raised ? `${money(c.raised)} raised` : ""].filter(Boolean).join(" · ");

/**
 * What a person is known for, from rounds and roles: the startups they backed (marks, best-funded first), else the
 * startup they built with its category, stage and money raised, else their firm. Null when none is tracked.
 */
export function PersonCompanies({ r, built }: { r: PersonRow; /** Founders and operators lead with the startup they built. */ built?: boolean }) {
  const c = r.built[0];
  if (built && c) return <Identity name={c.name} sub={companyFacts(c) || undefined} hue={c.hue} logo={c.logo} size="sm" href={c.href} />;
  if (r.portfolio.length)
    return (
      <div className={s.marksCell}>
        <AvatarStack people={r.portfolio.slice(0, 4)} square max={4} />
        <Stack gap={0}>
          <Text size="small" truncate>{names(r.portfolio, r.backed)}</Text>
          {r.focus.length > 0 && <Text size="micro" tone="muted" truncate>{r.focus.join(" · ")}</Text>}
        </Stack>
      </div>
    );
  if (c) return <Identity name={c.name} sub={companyFacts(c) || undefined} hue={c.hue} logo={c.logo} size="sm" href={c.href} />;
  if (r.firm) return <Identity name={r.firm.name} sub="Firm" hue={r.firm.hue} logo={r.firm.logo} size="sm" href={r.firm.href} />;
  return null;
}

/** The newest round a person joined: the startup, the round and the month. */
export function PersonLatest({ r }: { r: PersonRow }) {
  if (!r.latest) return null;
  return <Identity name={r.latest.name} sub={`${r.latest.round !== "Other" ? `${r.latest.round} · ` : ""}${month(r.latest.date)}`} hue={r.latest.hue} logo={r.latest.logo} size="sm" href={r.latest.href} />;
}

const richColumns = (built: boolean): Column<PersonRow>[] => [
  PERSON_NAME,
  { key: "known", label: built ? "Built" : "Backs or built", clip: true, phone: "line", render: (r) => <PersonCompanies r={r} built={built} /> },
  { key: "latest", label: "Latest round", phone: "hide", sort: (r) => r.latest?.date ?? "", render: (r) => <PersonLatest r={r} /> },
];
const RICH = {
  startups: [...richColumns(true), personCount("companies", "Startups", true), personCount("deals", "Investments", false)],
  deals: [...richColumns(false), personCount("deals", "Investments", true), personCount("leads", "Led", false)],
};

/** One person as a tile in a grid: who they are, what they back or built, their newest round and their counts. */
export function PersonTile({ r, built }: { r: PersonRow; /** Founders and operators lead with the startup they built. */ built?: boolean }) {
  const c = r.built[0];
  const counts = [r.deals && `${r.deals} ${r.deals === 1 ? "investment" : "investments"}`, r.leads && `${r.leads} led`, r.companies && `${r.companies} ${r.companies === 1 ? "startup" : "startups"}`].filter(Boolean).join(" · ");
  return (
    <Link href={r.href} className={s.personTile}>
      <Identity name={r.name} hue={r.hue} sub={r.headline || undefined} face />
      {r.portfolio.length && !(built && c) ? (
        <div className={s.personTileMarks}>
          {r.portfolio.slice(0, 4).map((m) => (
            <span key={m.name} className={s.personTileMark}>
              <Logo name={m.name} hue={m.hue} src={m.logo} size="sm" />
              <Text size="micro" tone="text2" truncate>{m.name}</Text>
            </span>
          ))}
        </div>
      ) : c ? (
        <Identity name={c.name} sub={companyFacts(c) || undefined} hue={c.hue} logo={c.logo} size="sm" />
      ) : r.firm ? (
        <Identity name={r.firm.name} sub="Firm" hue={r.firm.hue} logo={r.firm.logo} size="sm" />
      ) : null}
      {(r.latest || counts) && (
        <div className={s.personTileFoot}>
          {r.latest && <Text size="micro" tone="muted" truncate>Latest: {r.latest.name}, {month(r.latest.date)}</Text>}
          {counts && <Text size="micro" tone="text2">{counts}</Text>}
        </div>
      )}
    </Link>
  );
}

/** The most active people over the last 12 months of tracked rounds: rounds joined and the startups behind them. */
export function ActiveStrip({ people }: { people: PersonRow[] }) {
  if (!people.length) return null;
  return (
    <div className={s.activeStrip}>
      <Text size="small" weight="medium">Most active, last 12 months</Text>
      <div className={s.activeStripRow}>
        {people.map((r) => (
          <Link key={r.id} href={r.href} className={s.activeCard}>
            <Identity name={r.name} hue={r.hue} sub={r.headline || undefined} size="sm" face />
            <div className={s.activeCardFoot}>
              <AvatarStack people={r.recentMarks} square max={4} />
              <Text size="small" weight="medium">{r.recent} <Text size="micro" tone="muted">rounds</Text></Text>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

/** People: founders, angels and fund partners, operators. One entity per human; a person can hold several roles. */
export function PeopleExplorer({ first, total, src, label, active = [] }: { first: PersonRow[]; total: number; src: string; label: string; /** Most active over the last 12 months (the "active" view's strip). */ active?: PersonRow[] }) {
  const sp = useSearchParams();
  const view: PeopleView = (PEOPLE_VIEWS as readonly string[]).includes(sp.get("view") ?? "") ? (sp.get("view") as PeopleView) : "plain";
  const [role, setRole] = useState<(typeof PERSON_ROLES)[number]>(() => ((PERSON_ROLES as readonly string[]).includes(sp.get("role") ?? "") ? (sp.get("role") as (typeof PERSON_ROLES)[number]) : "All"));
  const state = useListState({ role: role === "All" ? "" : role, view: view === "plain" ? "" : view });
  const { q, setQ, setPage } = state;
  const plain = inFirst(state, first.length) && role === "All";
  const full = useFullRows<PersonRow>(src, !plain);
  const rows = full.rows ?? first;
  const filtered = useMemo(() => {
    const w = words(q);
    const has = (r: PersonRow) => role === "All" || (role === "Founders" ? r.founder : role === "Investors" ? r.investor : r.operator);
    const out = rows.filter((r) => has(r) && w.every((x) => `${r.name} ${r.headline}`.toLowerCase().includes(x)));
    // Rows arrive ranked by investments; founders and operators re-rank by startups.
    return byStartups(role) ? out.sort((a, c) => c.companies - a.companies || c.deals - a.deals) : out;
  }, [rows, q, role]);
  const clear = () => {
    setQ("");
    setRole("All");
    setPage(1);
  };
  const pending = !plain && !full.rows ? <RowsState failed={full.failed} retry={full.retry} noun="people" /> : undefined;
  const key = byStartups(role) ? "startups" : "deals";
  const rank = byStartups(role) ? { key: "companies", dir: "desc" as const } : { key: "deals", dir: "desc" as const };
  return (
    <>
      {view === "active" && !q && role === "All" && <ActiveStrip people={active} />}
      <div className={cx(s.cardBar)} onPointerEnter={full.prefetch} onFocus={full.prefetch}>
        <Segmented label="Role" options={PERSON_ROLES} value={role} onChange={(v) => { setRole(v); setPage(1); }} />
        <FilterField value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={`Search ${total.toLocaleString("en-US")} people`} />
      </div>
      {view === "cards" ? (
        <PersonGrid built={byStartups(role)} rows={filtered} total={full.rows ? undefined : total} pending={pending} state={state} onClear={clear} />
      ) : (
        <Paged label={label} columns={view === "plain" ? PERSON_COLUMNS[key] : RICH[key]} rows={filtered} rank={rank} total={full.rows ? undefined : total} pending={pending} state={state} rowHref={(r) => r.href} noun="people" onClear={clear} />
      )}
    </>
  );
}

/** People as a paged grid of tiles, in the list's rank order. */
function PersonGrid({ built, rows, total, pending, state, onClear }: { built: boolean; rows: PersonRow[]; total?: number; pending?: ReactNode; state: ReturnType<typeof useListState>; onClear: () => void }) {
  const { size, setSize, page, setPage } = state;
  const all = total ?? rows.length;
  const per = Number(size);
  const pages = Math.max(1, Math.ceil(all / per));
  const current = Math.min(page, pages);
  const shown = rows.slice((current - 1) * per, current * per);
  return (
    <>
      {pending ?? (shown.length ? (
        <div className={s.personGrid}>
          {shown.map((r) => <PersonTile key={r.id} r={r} built={built} />)}
        </div>
      ) : (
        <EmptyState icon={SearchX} title="No people match" action={<Button size="sm" onClick={onClear}>Clear filters</Button>} />
      ))}
      <Pager total={all} per={per} page={current} pages={pages} size={size} onSize={(v) => { setSize(v); setPage(1); }} onPage={setPage} />
    </>
  );
}
