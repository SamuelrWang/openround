"use client";

/** The startups table used on category pages: identity, one-liner, round, valuation, raised. Rows arrive ranked; headers re-sort. Rows open the dossier. */
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SearchX } from "lucide-react";
import { DataTable, FilterField, sortRows, ToggleChips, type Column } from "./interactive";
import { Pager, useListState } from "./list-state";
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
  { key: "name", label: "Startup", sort: (r) => r.name, render: (r) => <Identity name={r.name} hue={r.hue} logo={r.logo} sub={r.hq || undefined} size="sm" href={r.href} end={<NeedsInfo show={!!r.needsInfo} />} /> },
  { key: "oneLiner", label: "What they build", clip: true, render: (r) => <Text tone="text2">{r.oneLiner}</Text> },
  { key: "stage", label: "Round", sort: (r) => (tracked(r) ? STAGES.indexOf(r.stage) : 99), render: (r) => (tracked(r) ? <StageBadge stage={r.stage} /> : null) },
  { key: "valuation", label: "Valuation", numeric: true, strong: true, sort: (r) => r.valuation ?? -1, render: (r) => (!tracked(r) ? null : r.valuation ? money(r.valuation) : <Text tone="faint">Undisclosed</Text>) },
  { key: "raised", label: "Raised", numeric: true, muted: true, sort: (r) => r.raised ?? -1, render: (r) => (r.raised !== null && tracked(r) ? money(r.raised) : null) },
];

/** Rows arrive ranked (tracked first). Over 100 rows the table pages, 50 at a time; sorting covers every row. */
export function StartupTable({ rows, label }: { rows: StartupRow[]; label: string }) {
  return <DataTable label={label} columns={COLUMNS} rows={rows} free rowHref={(r) => r.href} pageSize={rows.length > 100 ? 50 : undefined} />;
}

/**
 * A category's startups with filters (round, region), a live search over name, one-liner and tags, sorting
 * and 10 / 25 / 50 rows per page. Filtering runs in the browser over a compact row list: a few thousand rows
 * filter in well under a frame and the page stays static. Every choice lives in the URL (?q, stage, region,
 * sort, size, page) so a view can be shared and survives Back.
 */
export function CategoryExplorer({ rows, label, stages, regions }: { rows: StartupRow[]; label: string; stages: readonly string[]; regions: readonly string[] }) {
  const sp = useSearchParams();
  const list = (k: string) => (sp.get(k) ?? "").split(",").filter(Boolean);
  const [stage, setStage] = useState<string[]>(list("stage"));
  const [region, setRegion] = useState<string[]>(list("region"));
  const { q, setQ, sort, setSort, size, setSize, page, setPage } = useListState({ stage: stage.join(","), region: region.join(",") });

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matchesQ = (r: StartupRow) => !words.length || words.every((w) => `${r.name} ${r.oneLiner} ${r.tags ?? ""}`.toLowerCase().includes(w));
  const inStage = (r: StartupRow) => !stage.length || stage.includes(r.tier === "tracked" ? r.stage : "Undisclosed");
  const inRegion = (r: StartupRow) => !region.length || region.includes(r.region ?? "Unknown");

  // Each chip counts the rows it would show with the other filters applied, so no choice hides rows by surprise.
  const stageCounts = useMemo(() => count(rows.filter((r) => matchesQ(r) && inRegion(r)), (r) => (r.tier === "tracked" ? r.stage : "Undisclosed")), [rows, q, region]); // eslint-disable-line react-hooks/exhaustive-deps
  const regionCounts = useMemo(() => count(rows.filter((r) => matchesQ(r) && inStage(r)), (r) => r.region ?? "Unknown"), [rows, q, stage]); // eslint-disable-line react-hooks/exhaustive-deps
  const filtered = useMemo(() => rows.filter((r) => matchesQ(r) && inStage(r) && inRegion(r)), [rows, q, stage, region]); // eslint-disable-line react-hooks/exhaustive-deps
  const sorted = useMemo(() => sortRows(filtered, COLUMNS, sort), [filtered, sort]);

  const per = Number(size);
  const pages = Math.max(1, Math.ceil(sorted.length / per));
  const current = Math.min(page, pages);
  const visible = sorted.slice((current - 1) * per, current * per);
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
      <div className={cx(s.cardBar)}>
        <FilterField value={q} onChange={reset(setQ)} placeholder={`Search ${rows.length.toLocaleString("en-US")} startups`} />
      </div>
      <div className={cx(s.cardBar)}>
        <ToggleChips label="Round" selected={stage} onChange={reset(setStage)} options={stages.filter((x) => stageCounts.get(x) || stage.includes(x)).map((x) => ({ value: x, label: x, count: stageCounts.get(x) ?? 0 }))} />
      </div>
      <div className={cx(s.cardBar)}>
        <ToggleChips label="Region" selected={region} onChange={reset(setRegion)} options={regions.filter((x) => regionCounts.get(x) || region.includes(x)).map((x) => ({ value: x, label: x, count: regionCounts.get(x) ?? 0 }))} />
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
        empty={<EmptyState icon={SearchX} title="No startups match" action={<Button size="sm" onClick={clear}>Clear filters</Button>} />}
        footer={<Pager total={sorted.length} per={per} page={current} pages={pages} size={size} onSize={reset(setSize)} onPage={setPage} />}
      />
    </>
  );
}

function count<T>(rows: T[], key: (r: T) => string) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + 1);
  return m;
}

export interface DealRow {
  id: string;
  name: string;
  hue: Hue;
  logo?: string | null;
  href: string;
  category: string;
  round: string;
  /** Display date and a sortable key. */
  date: string;
  dateKey: string;
  amount: number | null;
  lead: boolean;
}

const DEAL_COLUMNS: Column<DealRow>[] = [
  { key: "name", label: "Company", sort: (r) => r.name, render: (r) => <Identity name={r.name} hue={r.hue} logo={r.logo} sub={r.category} size="sm" href={r.href} /> },
  { key: "round", label: "Round", sort: (r) => r.round, render: (r) => <StageBadge stage={r.round} /> },
  { key: "lead", label: "Role", sort: (r) => Number(r.lead), render: (r) => (r.lead ? <Pill tone="black">Lead</Pill> : <Text size="small" tone="muted">Participant</Text>) },
  { key: "date", label: "Date", sort: (r) => r.dateKey, render: (r) => r.date },
  { key: "amount", label: "Round size", numeric: true, sort: (r) => r.amount ?? -1, render: (r) => (r.amount !== null ? money(r.amount) : <Text tone="faint">Undisclosed</Text>) },
];

/** An investor's deals: one row per round, newest first, 20 per page; rows open the startup. */
export function PortfolioTable({ rows, label }: { rows: DealRow[]; label: string }) {
  return <DataTable label={label} columns={DEAL_COLUMNS} rows={rows} free initialSort={{ key: "date", dir: "desc" }} pageSize={20} rowHref={(r) => r.href} />;
}
