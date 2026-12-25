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
import { AvatarStack, Button, cx, EmptyState, Identity, Stack, Text, type Hue } from "./ui";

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

/** A startup mark: name, colour slot, stored logo (left out when none) and slug (links to /s/<slug>). */
export interface PersonMark {
  name: string;
  /** Monogram colour slot, sent only when there is no logo (a logo that fails to load falls back to "well"). */
  hue?: Hue;
  /** Shortened to save bytes over ~19k rows: ".svg" = /logos/startups/<slug>.svg, "x.png" = /logos/startups/x.png; else the full path. Read it with markLogo(). */
  logo?: string;
  slug: string;
}
const markLogo = (m: PersonMark) => (!m.logo ? null : m.logo.startsWith("/") ? m.logo : `/logos/startups/${m.logo.startsWith(".") ? m.slug : ""}${m.logo}`);
const withLogo = (marks: PersonMark[]) => marks.map((m) => ({ name: m.name, hue: m.hue, logo: markLogo(m) }));

/** One /people row. Keys with nothing to show are left out: the full list ships for every person. */
export interface PersonRow {
  id: string;
  name: string;
  hue: Hue;
  headline?: string;
  founder?: true;
  investor?: true;
  operator?: true;
  companies?: number;
  deals?: number;
  leads?: number;
  /** Distinct startups backed; with it, up to four of them (best-funded first) and the top two categories. */
  backed?: number;
  marks?: PersonMark[];
  focus?: string[];
  latest?: PersonMark & { round: string; date: string };
  /** The startup they founded (else work at): its category, stage and money raised. */
  built?: PersonMark & { category: string; stage?: string; raised?: number };
  /** Their firm, only when they back and built nothing tracked. */
  firm?: { name: string; hue: Hue; logo?: string; href: string };
}

/** Someone in the most-active strip: rounds joined in the last 12 months of tracked rounds, and those startups. */
export interface ActivePerson {
  id: string;
  name: string;
  hue: Hue;
  headline: string;
  rounds: number;
  marks: PersonMark[];
}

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
const personHref = (r: { id: string }) => `/people/${r.id}`;
const personCount = (key: "companies" | "deals" | "leads", label: string, lead: boolean): Column<PersonRow> => ({ key, label, numeric: true, strong: lead, muted: !lead, sort: (r) => r[key] ?? 0, render: (r) => count(r[key] ?? 0) });

/** "Scale AI, Rippling +56": the first two names of a run of startups, then how many more. */
const names = (marks: PersonMark[], total: number) => `${marks.slice(0, 2).map((m) => m.name).join(", ")}${total > 2 ? ` +${total - 2}` : ""}`;
/** "Robotics · Series B · $1.1B raised" from a company's own facts; blanks are left out. */
const companyFacts = (c: NonNullable<PersonRow["built"]>) => [c.category, c.stage ?? "", c.raised ? `${money(c.raised)} raised` : ""].filter(Boolean).join(" · ");
const builtCell = (c: NonNullable<PersonRow["built"]>) => <Identity name={c.name} sub={companyFacts(c) || undefined} hue={c.hue} logo={markLogo(c)} size="sm" href={`/s/${c.slug}`} />;

/**
 * What a person is known for: the startups they backed (marks, best-funded first, and their top sectors), else the
 * startup they built, else their firm. `built` (founders, operators) puts the startup they built first.
 */
export function PersonCompanies({ r, built }: { r: PersonRow; built?: boolean }) {
  if (built && r.built) return builtCell(r.built);
  if (r.marks?.length)
    return (
      <div className={s.marksCell}>
        <AvatarStack people={withLogo(r.marks)} square max={4} />
        <Stack gap={0}>
          <Text size="small" truncate>{names(r.marks, r.backed ?? r.marks.length)}</Text>
          {r.focus?.length ? <Text size="micro" tone="muted" truncate>{r.focus.join(" · ")}</Text> : null}
        </Stack>
      </div>
    );
  if (r.built) return builtCell(r.built);
  if (r.firm) return <Identity name={r.firm.name} sub="Firm" hue={r.firm.hue} logo={r.firm.logo} size="sm" href={r.firm.href} />;
  return null;
}

/** The newest round a person joined: the startup, the round and the month. */
export function PersonLatest({ r }: { r: PersonRow }) {
  if (!r.latest) return null;
  return <Identity name={r.latest.name} sub={`${r.latest.round !== "Other" ? `${r.latest.round} · ` : ""}${month(r.latest.date)}`} hue={r.latest.hue} logo={markLogo(r.latest)} size="sm" href={`/s/${r.latest.slug}`} />;
}

const PERSON_NAME: Column<PersonRow> = { key: "name", label: "Person", sort: (r) => r.name, render: (r) => <Identity name={r.name} hue={r.hue} sub={r.headline || undefined} size="sm" href={personHref(r)} face /> };
const personColumns = (built: boolean): Column<PersonRow>[] => [
  PERSON_NAME,
  { key: "known", label: built ? "Built" : "Backs or built", clip: true, phone: "line", render: (r) => <PersonCompanies r={r} built={built} /> },
  { key: "latest", label: "Latest round", phone: "hide", sort: (r) => r.latest?.date ?? "", render: (r) => <PersonLatest r={r} /> },
];
/** The number the list ranks by comes first; founders and operators rank by startups, everyone else by investments. */
const PERSON_COLUMNS = {
  startups: [...personColumns(true), personCount("companies", "Startups", true), personCount("deals", "Investments", false)],
  deals: [...personColumns(false), personCount("deals", "Investments", true), personCount("leads", "Led", false)],
};

/** The most active people over the last 12 months of tracked rounds: rounds joined and the startups behind them. */
export function ActiveStrip({ people }: { people: ActivePerson[] }) {
  if (!people.length) return null;
  return (
    <div className={s.activeStrip}>
      <Text size="small" weight="medium">Most active, last 12 months</Text>
      <div className={s.activeStripRow}>
        {people.map((r) => (
          <Link key={r.id} href={personHref(r)} className={s.activeCard}>
            <Identity name={r.name} hue={r.hue} sub={r.headline || undefined} size="sm" face />
            <div className={s.activeCardFoot}>
              <AvatarStack people={withLogo(r.marks)} square max={4} />
              <Text size="small" weight="medium">{r.rounds} <Text size="micro" tone="muted">{r.rounds === 1 ? "round" : "rounds"}</Text></Text>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

/**
 * People: founders, angels and fund partners, operators. One entity per human; a person can hold several roles.
 * The most-active strip tops the default view and steps aside while searching or filtering.
 */
export function PeopleExplorer({ first, total, src, label, active = [] }: { first: PersonRow[]; total: number; src: string; label: string; active?: ActivePerson[] }) {
  const sp = useSearchParams();
  const [role, setRole] = useState<(typeof PERSON_ROLES)[number]>(() => ((PERSON_ROLES as readonly string[]).includes(sp.get("role") ?? "") ? (sp.get("role") as (typeof PERSON_ROLES)[number]) : "All"));
  const state = useListState({ role: role === "All" ? "" : role });
  const { q, setQ, setPage } = state;
  const plain = inFirst(state, first.length) && role === "All";
  const full = useFullRows<PersonRow>(src, !plain);
  const rows = full.rows ?? first;
  const filtered = useMemo(() => {
    const w = words(q);
    const has = (r: PersonRow) => role === "All" || (role === "Founders" ? r.founder : role === "Investors" ? r.investor : r.operator);
    const out = rows.filter((r) => has(r) && w.every((x) => `${r.name} ${r.headline ?? ""}`.toLowerCase().includes(x)));
    // Rows arrive ranked by investments; founders and operators re-rank by startups.
    return byStartups(role) ? out.sort((a, c) => (c.companies ?? 0) - (a.companies ?? 0) || (c.deals ?? 0) - (a.deals ?? 0)) : out;
  }, [rows, q, role]);
  const clear = () => {
    setQ("");
    setRole("All");
    setPage(1);
  };
  return (
    <>
      {!q && role === "All" && <ActiveStrip people={active} />}
      <div className={cx(s.cardBar)} onPointerEnter={full.prefetch} onFocus={full.prefetch}>
        <Segmented label="Role" options={PERSON_ROLES} value={role} onChange={(v) => { setRole(v); setPage(1); }} />
        <FilterField value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={`Search ${total.toLocaleString("en-US")} people`} />
      </div>
      <Paged label={label} columns={PERSON_COLUMNS[byStartups(role) ? "startups" : "deals"]} rows={filtered} rank={byStartups(role) ? { key: "companies", dir: "desc" } : { key: "deals", dir: "desc" }} total={full.rows ? undefined : total} pending={!plain && !full.rows ? <RowsState failed={full.failed} retry={full.retry} noun="people" /> : undefined} state={state} rowHref={personHref} noun="people" onClear={clear} />
    </>
  );
}
