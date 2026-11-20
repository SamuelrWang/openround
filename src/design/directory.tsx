"use client";

/**
 * Directory tables for the investors and people indexes. Same mechanics as CategoryExplorer (filter in the
 * browser over a compact row list, every choice in the URL), different shape: a ranked leaderboard of firms
 * filtered by type and by the categories they actually back (computed from rounds), and a people list filtered
 * by role.
 */
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SearchX } from "lucide-react";
import { DataTable, FilterField, Pagination, Segmented, ToggleChips, type Column } from "./interactive";
import b from "./base.module.css";
import d from "./data.module.css";
import s from "./surfaces.module.css";
import { Button, cx, EmptyState, FirmTier, Identity, Text, type Hue } from "./ui";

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
  tier: 1 | 2 | 3 | null;
  rounds: number;
  leads: number;
  /** Startups backed (rounds + accelerator alumni) per category slug, the firm's strongest lean first. */
  mix: [string, number][];
  /** Stage band from rounds, e.g. "Seed – Series B"; "" when none. */
  stages: string;
  /** Lowest stage in the band, for sorting. */
  stageKey: number;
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
}

const SIZES = ["10", "25", "50"] as const;
const DEFAULT_SIZE = "25";
type Sort = { key: string; dir: "asc" | "desc" } | null;

/** Search, sort, page size and page, kept in the URL alongside the caller's own filters. */
function useListState(extra: Record<string, string>) {
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [sort, setSort] = useState<Sort>(() => {
    const [key, dir] = (sp.get("sort") ?? "").split(".");
    return key && (dir === "asc" || dir === "desc") ? { key, dir } : null;
  });
  const [size, setSize] = useState<(typeof SIZES)[number]>(() => ((SIZES as readonly string[]).includes(sp.get("size") ?? "") ? (sp.get("size") as (typeof SIZES)[number]) : DEFAULT_SIZE));
  const [page, setPage] = useState(() => Math.max(1, Number(sp.get("page")) || 1));
  const extraKey = JSON.stringify(extra);
  useEffect(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    for (const [k, v] of Object.entries(JSON.parse(extraKey) as Record<string, string>)) if (v) p.set(k, v);
    if (sort) p.set("sort", `${sort.key}.${sort.dir}`);
    if (size !== DEFAULT_SIZE) p.set("size", size);
    if (page > 1) p.set("page", String(page));
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [q, extraKey, sort, size, page]);
  return { sp, q, setQ, sort, setSort, size, setSize, page, setPage };
}

function sortRows<R>(rows: R[], columns: Column<R>[], sort: Sort) {
  const col = columns.find((c) => c.key === sort?.key);
  if (!sort || !col?.sort) return rows;
  const by = col.sort;
  return [...rows].sort((a, c) => {
    const x = by(a);
    const y = by(c);
    const n = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return sort.dir === "asc" ? n : -n;
  });
}

function Pager({ total, per, page, pages, size, onSize, onPage }: { total: number; per: number; page: number; pages: number; size: (typeof SIZES)[number]; onSize: (v: (typeof SIZES)[number]) => void; onPage: (n: number) => void }) {
  return (
    <div className={d.tablePager}>
      <span className={cx(b.small, b.toneMuted)}>{total ? `${((page - 1) * per + 1).toLocaleString("en-US")}–${Math.min(page * per, total).toLocaleString("en-US")} of ${total.toLocaleString("en-US")}` : "0 of 0"}</span>
      <div className={cx(b.row, b.g3, b.wrap)}>
        <Segmented label="Rows per page" options={SIZES} value={size} onChange={onSize} />
        {pages > 1 && <Pagination key={`${pages}-${per}`} pages={pages} page={page} onChange={onPage} />}
      </div>
    </div>
  );
}

function Paged<R extends { id: string }>({ label, columns, rows, state, rowHref, noun, onClear }: { label: string; columns: Column<R>[]; rows: R[]; state: ReturnType<typeof useListState>; rowHref: (r: R) => string; noun: string; onClear: () => void }) {
  const { sort, setSort, size, setSize, page, setPage } = state;
  const sorted = useMemo(() => sortRows(rows, columns, sort), [rows, columns, sort]);
  const per = Number(size);
  const pages = Math.max(1, Math.ceil(sorted.length / per));
  const current = Math.min(page, pages);
  return (
    <DataTable
      label={label}
      columns={columns}
      rows={sorted.slice((current - 1) * per, current * per)}
      free
      manual
      sort={sort}
      onSort={(v) => {
        setSort(v);
        setPage(1);
      }}
      rowHref={rowHref}
      empty={<EmptyState icon={SearchX} title={`No ${noun} match`} action={<Button size="sm" onClick={onClear}>Clear filters</Button>} />}
      footer={<Pager total={sorted.length} per={per} page={current} pages={pages} size={size} onSize={(v) => { setSize(v); setPage(1); }} onPage={setPage} />}
    />
  );
}

const words = (q: string) => q.trim().toLowerCase().split(/\s+/).filter(Boolean);
const count = (n: number) => (n ? n.toLocaleString("en-US") : <Text tone="faint">—</Text>);

/**
 * Investors ranked by tracked rounds. Type is a segmented bar; sectors are the startup categories, counted from
 * what each firm actually backed. Picking sectors re-ranks by startups backed in them, and the Backs column puts
 * those sectors first.
 */
export function InvestorExplorer({ rows, categories, label }: { rows: FirmRow[]; categories: { slug: string; name: string }[]; label: string }) {
  const name = useMemo(() => new Map(categories.map((c) => [c.slug, c.name])), [categories]);
  const sp = useSearchParams();
  const [kind, setKind] = useState<(typeof FIRM_KINDS)[number]>(() => ((FIRM_KINDS as readonly string[]).includes(sp.get("type") ?? "") ? (sp.get("type") as (typeof FIRM_KINDS)[number]) : "All"));
  const [sector, setSector] = useState<string[]>(() => (sp.get("sector") ?? "").split(",").filter((x) => name.has(x)));
  const state = useListState({ type: kind === "All" ? "" : kind, sector: sector.join(",") });
  const { q, setQ, setPage } = state;

  const inSector = (r: FirmRow) => sector.reduce((n, c) => n + (r.mix.find(([x]) => x === c)?.[1] ?? 0), 0);
  const columns = useMemo<Column<FirmRow>[]>(
    () => [
      { key: "name", label: "Firm", sort: (r) => r.name, render: (r) => <Identity name={r.name} hue={r.hue} logo={r.logo} sub={r.sub} size="sm" href={r.href} end={<FirmTier tier={r.tier} />} /> },
      {
        key: "backs",
        label: sector.length ? "In these sectors" : "Leans toward",
        sort: sector.length ? (r) => r.mix.filter(([c]) => sector.includes(c)).reduce((n, [, v]) => n + v, 0) : undefined,
        clip: true,
        render: (r) => {
          const top = [...r.mix.filter(([c]) => sector.includes(c)), ...r.mix.filter(([c]) => !sector.includes(c))].slice(0, 2);
          return top.length ? <Text tone="text2">{top.map(([c, n]) => `${name.get(c)} ${n}`).join(" · ")}</Text> : null;
        },
      },
      { key: "stages", label: "Stages", sort: (r) => (r.stages ? r.stageKey : 99), render: (r) => (r.stages ? <Text tone="text2">{r.stages}</Text> : null) },
      { key: "rounds", label: "Rounds", numeric: true, strong: true, sort: (r) => r.rounds, render: (r) => count(r.rounds) },
      { key: "leads", label: "Led", numeric: true, muted: true, sort: (r) => r.leads, render: (r) => count(r.leads) },
    ],
    [sector, name],
  );

  const matches = (r: FirmRow) => words(q).every((w) => r.name.toLowerCase().includes(w) || r.sub.toLowerCase().includes(w));
  const ofKind = (r: FirmRow) => kind === "All" || r.kind === kind;
  // Sector chips count firms that backed at least one startup there, with the other filters applied.
  const sectorCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) if (matches(r) && ofKind(r)) for (const [c] of r.mix) m.set(c, (m.get(c) ?? 0) + 1);
    return m;
  }, [rows, q, kind]); // eslint-disable-line react-hooks/exhaustive-deps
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
      <div className={cx(s.cardBar)}>
        <Segmented label="Investor type" options={FIRM_KINDS} value={kind} onChange={(v) => { setKind(v); setPage(1); }} />
        <FilterField value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={`Search ${rows.length.toLocaleString("en-US")} investors`} />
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
      <Paged label={label} columns={columns} rows={filtered} state={state} rowHref={(r) => r.href} noun="investors" onClear={clear} />
    </>
  );
}

export const PERSON_ROLES = ["All", "Founders", "Investors", "Operators"] as const;
const PERSON_COLUMNS: Column<PersonRow>[] = [
  { key: "name", label: "Person", sort: (r) => r.name, render: (r) => <Identity name={r.name} hue={r.hue} sub={r.headline || undefined} size="sm" href={r.href} face /> },
  { key: "companies", label: "Startups", numeric: true, strong: true, sort: (r) => r.companies, render: (r) => count(r.companies) },
  { key: "deals", label: "Investments", numeric: true, muted: true, sort: (r) => r.deals, render: (r) => count(r.deals) },
];

/** People: founders, angels and fund partners, operators. One entity per human; a person can hold several roles. */
export function PeopleExplorer({ rows, label }: { rows: PersonRow[]; label: string }) {
  const sp = useSearchParams();
  const [role, setRole] = useState<(typeof PERSON_ROLES)[number]>(() => ((PERSON_ROLES as readonly string[]).includes(sp.get("role") ?? "") ? (sp.get("role") as (typeof PERSON_ROLES)[number]) : "All"));
  const state = useListState({ role: role === "All" ? "" : role });
  const { q, setQ, setPage } = state;
  const filtered = useMemo(() => {
    const w = words(q);
    const has = (r: PersonRow) => role === "All" || (role === "Founders" ? r.founder : role === "Investors" ? r.investor : r.operator);
    const out = rows.filter((r) => has(r) && w.every((x) => `${r.name} ${r.headline}`.toLowerCase().includes(x)));
    // Rows arrive ranked by startups + investments; a role re-ranks by its own number.
    return role === "Investors" ? out.sort((a, c) => c.deals - a.deals) : role === "Founders" || role === "Operators" ? out.sort((a, c) => c.companies - a.companies) : out;
  }, [rows, q, role]);
  const clear = () => {
    setQ("");
    setRole("All");
    setPage(1);
  };
  return (
    <>
      <div className={cx(s.cardBar)}>
        <Segmented label="Role" options={PERSON_ROLES} value={role} onChange={(v) => { setRole(v); setPage(1); }} />
        <FilterField value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={`Search ${rows.length.toLocaleString("en-US")} people`} />
      </div>
      <Paged label={label} columns={PERSON_COLUMNS} rows={filtered} state={state} rowHref={(r) => r.href} noun="people" onClear={clear} />
    </>
  );
}
