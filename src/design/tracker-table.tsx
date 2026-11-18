"use client";

/** The startups table used on category pages: identity, one-liner, round, valuation, raised. Rows arrive ranked; headers re-sort. Rows open the dossier. */
import { DataTable, type Column } from "./interactive";
import { money } from "./ui-blocks";
import { Identity, Pill, StageBadge, STAGES, Text, type Hue, type Stage } from "./ui";

export interface StartupRow {
  id: string;
  name: string;
  hue: Hue;
  logo?: string | null;
  hq: string;
  oneLiner: string;
  stage: Stage;
  valuation: number | null;
  raised: number;
  href: string;
}

const COLUMNS: Column<StartupRow>[] = [
  { key: "name", label: "Startup", sort: (r) => r.name, render: (r) => <Identity name={r.name} hue={r.hue} logo={r.logo} sub={r.hq} size="sm" href={r.href} /> },
  { key: "oneLiner", label: "What they build", clip: true, render: (r) => <Text tone="text2">{r.oneLiner}</Text> },
  { key: "stage", label: "Round", sort: (r) => STAGES.indexOf(r.stage), render: (r) => <StageBadge stage={r.stage} /> },
  { key: "valuation", label: "Valuation", numeric: true, strong: true, sort: (r) => r.valuation ?? -1, render: (r) => (r.valuation ? money(r.valuation) : <Text tone="faint">Undisclosed</Text>) },
  { key: "raised", label: "Raised", numeric: true, muted: true, sort: (r) => r.raised, render: (r) => money(r.raised) },
];

export function StartupTable({ rows, label }: { rows: StartupRow[]; label: string }) {
  return <DataTable label={label} columns={COLUMNS} rows={rows} free rowHref={(r) => r.href} />;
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

/** An investor's deals: one row per round, earliest first; rows open the startup. */
export function PortfolioTable({ rows, label }: { rows: DealRow[]; label: string }) {
  return <DataTable label={label} columns={DEAL_COLUMNS} rows={rows} free initialSort={{ key: "date", dir: "asc" }} rowHref={(r) => r.href} />;
}
