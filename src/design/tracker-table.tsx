"use client";

/** The startups table used on category pages: identity, one-liner, round, valuation, raised. Rows arrive ranked; headers re-sort. Rows open the dossier. */
import { useMemo, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SearchX } from "lucide-react";
import b from "./base.module.css";
import { CellBlank, DataTable, FilterField, sortRows, ToggleChips, type Column, type Sort } from "./interactive";
import { DEAL_SORT, type DealRow } from "./order";
import { Pager, RowsState, useFullRows, useListState } from "./list-state";
import s from "./surfaces.module.css";
import { money } from "./ui-blocks";
import { Button, cx, EmptyState, Identity, Pill, StageBadge, STAGES, NeedsInfo, Text, type Hue, type Stage } from "./ui";

export interface StartupRow {
  id: string;
  /** Region from the HQ (filter only). */
  region?: string;
  /** Lower-case tags, searched along with name and one-liner. */
  tags?: string;
  name: string;
  hue: Hue;
  logo?: string | null;
  hq: string;
  oneLiner: string;
  /** Core facts missing: the row shows the Needs info pill. */
  needsInfo?: boolean;
  /** Discovered rows leave round, valuation and raised blank. */
  tier: "tracked" | "discovered";
  stage: Stage;
  valuation: number | null;
  raised: number | null;
  href: string;
}

const tracked = (r: StartupRow) => r.tier === "tracked";
const COLUMNS: Column<StartupRow>[] = [
  { key: "name", label: "Startup", sort: (r) => r.name, render: (r) => <Identity name={r.name} hue={r.hue} logo={r.logo} sub={r.hq ? <span className={b.hidePhone}>{r.hq}</span> : undefined} size="sm" href={r.href} end={<NeedsInfo show={!!r.needsInfo} />} /> },
  // Phones swap the HQ under the name for the one-liner on a line of its own.
  { key: "oneLiner", label: "What they build", clip: true, phone: "line", render: (r) => (r.oneLiner ? <Text tone="text2">{r.oneLiner}</Text> : null) },
  { key: "stage", label: "Round", sort: (r) => (tracked(r) ? STAGES.indexOf(r.stage) : 99), render: (r) => (tracked(r) ? <StageBadge stage={r.stage} /> : null) },
  { key: "valuation", label: "Valuation", numeric: true, strong: true, sort: (r) => r.valuation ?? -1, render: (r) => (!tracked(r) ? null : r.valuation ? money(r.valuation) : <CellBlank>Undisclosed</CellBlank>) },
  { key: "raised", label: "Raised", numeric: true, muted: true, sort: (r) => r.raised ?? -1, render: (r) => (r.raised !== null && tracked(r) ? money(r.raised) : null) },
];

/** Rows arrive ranked (tracked first). Over 100 rows the table pages, 50 at a time; sorting covers every row. */
export function StartupTable({ rows, label }: { rows: StartupRow[]; label: string }) {
  return <DataTable label={label} columns={COLUMNS} rows={rows} free rowHref={(r) => r.href} pageSize={rows.length > 100 ? 50 : undefined} />;
}

/**
 * A category's startups with filters (round, region), a live search over name, one-liner and tags, sorting
 * and 10 / 25 / 50 rows per page. The page embeds only the first rows of the default view; a search, filter, sort
 * or later page loads the compact list of every row once (`src`), and filtering runs in the browser: a few
 * thousand rows filter in well under a frame and the page stays static. Every choice lives in the URL (?q, stage, region,
 * sort, size, page) so a view can be shared and survives Back.
 */
export function CategoryExplorer({ first, total, src, counts, label, stages, regions }: { first: StartupRow[]; total: number; src: string; /** Unfiltered chip counts over every row. */ counts: { stage: [string, number][]; region: [string, number][] }; label: string; stages: readonly string[]; /** Region chips: value in the URL, label on the chip. */ regions: readonly { value: string; label: string }[] }) {
  const sp = useSearchParams();
  const list = (k: string) => (sp.get(k) ?? "").split(",").filter(Boolean);
  const [stage, setStage] = useState<string[]>(list("stage"));
  const [region, setRegion] = useState<string[]>(list("region"));
  const { q, setQ, sort, setSort, size, setSize, page, setPage } = useListState({ stage: stage.join(","), region: region.join(",") });
  // The page embeds the first rows of the default view; anything else loads every row once.
  const plain = !q.trim() && !sort && !stage.length && !region.length && page * Number(size) <= first.length;
  const full = useFullRows<StartupRow>(src, !plain);
  const rows = full.rows ?? first;

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matchesQ = (r: StartupRow) => !words.length || words.every((w) => `${r.name} ${r.oneLiner} ${r.tags ?? ""}`.toLowerCase().includes(w));
  const inStage = (r: StartupRow) => !stage.length || stage.includes(r.tier === "tracked" ? r.stage : "Undisclosed");
  const inRegion = (r: StartupRow) => !region.length || region.includes(r.region ?? "Unknown");

  // Each chip counts the rows it would show with the other filters applied, so no choice hides rows by surprise.
  const stageCounts = useMemo(() => (full.rows ? count(rows.filter((r) => matchesQ(r) && inRegion(r)), (r) => (r.tier === "tracked" ? r.stage : "Undisclosed")) : new Map(counts.stage)), [full.rows, counts, rows, q, region]); // eslint-disable-line react-hooks/exhaustive-deps
  const regionCounts = useMemo(() => (full.rows ? count(rows.filter((r) => matchesQ(r) && inStage(r)), (r) => r.region ?? "Unknown") : new Map(counts.region)), [full.rows, counts, rows, q, stage]); // eslint-disable-line react-hooks/exhaustive-deps
  const filtered = useMemo(() => rows.filter((r) => matchesQ(r) && inStage(r) && inRegion(r)), [rows, q, stage, region]); // eslint-disable-line react-hooks/exhaustive-deps
  const sorted = useMemo(() => sortRows(filtered, COLUMNS, sort), [filtered, sort]);

  const shown = full.rows ? sorted.length : total;
  const per = Number(size);
  const pages = Math.max(1, Math.ceil(shown / per));
  const current = Math.min(page, pages);
  const pending = !plain && !full.rows;
  const visible = pending ? [] : sorted.slice((current - 1) * per, current * per);
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };
  const clear = () => {
    setQ("");
    setStage([]);
    setRegion([]);
    setPage(1);
  };

  return (
    <>
      <div className={cx(s.cardBar)} onPointerEnter={full.prefetch} onFocus={full.prefetch}>
        <FilterField value={q} onChange={reset(setQ)} placeholder={`Search ${total.toLocaleString("en-US")} startups`} />
      </div>
      <div className={cx(s.cardBar)}>
        <ToggleChips label="Round" selected={stage} onChange={reset(setStage)} options={stages.filter((x) => stageCounts.get(x) || stage.includes(x)).map((x) => ({ value: x, label: x, count: stageCounts.get(x) ?? 0 }))} />
      </div>
      <div className={cx(s.cardBar)}>
        <ToggleChips label="Region" selected={region} onChange={reset(setRegion)} options={regions.filter((x) => regionCounts.get(x.value) || region.includes(x.value)).map((x) => ({ value: x.value, label: x.label, count: regionCounts.get(x.value) ?? 0 }))} />
      </div>
      <DataTable
        label={label}
        columns={COLUMNS}
        rows={visible}
        free
        manual
        sort={sort}
        onSort={(v) => {
          setSort(v);
          setPage(1);
        }}
        rowHref={(r) => r.href}
        empty={pending ? <RowsState failed={full.failed} retry={full.retry} noun="startups" /> : <EmptyState icon={SearchX} title="No startups match" action={<Button size="sm" onClick={clear}>Clear filters</Button>} />}
        footer={<Pager total={shown} per={per} page={current} pages={pages} size={size} onSize={reset(setSize)} onPage={setPage} />}
      />
    </>
  );
}

function count<T>(rows: T[], key: (r: T) => string) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
  return m;
}

export type { DealRow };

const DEAL_COLUMNS: Column<DealRow>[] = [
  { key: "name", label: "Company", sort: DEAL_SORT.name, render: (r) => <Identity name={r.name} hue={r.hue} logo={r.logo} sub={r.category} size="sm" href={r.href} /> },
  { key: "round", label: "Round", sort: DEAL_SORT.round, render: (r) => <StageBadge stage={r.round} /> },
  { key: "lead", label: "Role", sort: DEAL_SORT.lead, render: (r) => (r.lead ? <Pill tone="black">Lead</Pill> : <Text size="small" tone="muted">Participant</Text>) },
  { key: "date", label: "Date", sort: DEAL_SORT.date, render: (r) => r.date },
  { key: "amount", label: "Round size", numeric: true, sort: DEAL_SORT.amount, render: (r) => (r.amount !== null ? money(r.amount) : <CellBlank>Undisclosed</CellBlank>) },
];

/**
 * An investor's deals: one row per round, newest first; rows open the startup. Alone it holds every row and
 * pages 20 at a time. `paged`: the server sorted the deals (`?sort=` in the URL) and sent only the first ones; a
 * header click re-sorts through the URL (`paged.query` holds the rest of it, e.g. "tab=portfolio") and
 * `paged.more` (LoadMore) reveals the next ones.
 */
export function PortfolioTable({ rows, label, paged }: { rows: DealRow[]; label: string; paged?: { sort: NonNullable<Sort>; query: string; more?: ReactNode } }) {
  if (paged) return <UrlSortedTable rows={rows} label={label} {...paged} />;
  return <DataTable label={label} columns={DEAL_COLUMNS} rows={rows} free initialSort={{ key: "date", dir: "desc" }} pageSize={20} rowHref={(r) => r.href} />;
}

function UrlSortedTable({ rows, label, sort, query, more }: { rows: DealRow[]; label: string; sort: NonNullable<Sort>; query: string; more?: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const resort = (v: NonNullable<Sort>) => {
    const p = new URLSearchParams(query);
    p.set("sort", `${v.key}.${v.dir}`);
    router.replace(`${pathname}?${p.toString()}`, { scroll: false });
  };
  return <DataTable label={label} columns={DEAL_COLUMNS} rows={rows} free manual sort={sort} onSort={resort} rowHref={(r) => r.href} footer={more} />;
}
