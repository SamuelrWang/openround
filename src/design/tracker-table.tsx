"use client";

/** The startups table used on category pages: identity, one-liner, round, valuation, raised. Rows open the dossier. */
import { DataTable, type Column } from "./interactive";
import { money } from "./ui-blocks";
import { Identity, StageBadge, STAGES, Text, type Hue, type Stage } from "./ui";

export interface StartupRow {
  id: string;
  name: string;
  hue: Hue;
  hq: string;
  oneLiner: string;
  stage: Stage;
  valuation: number | null;
  raised: number;
  href: string;
}

const COLUMNS: Column<StartupRow>[] = [
  { key: "name", label: "Startup", sort: (r) => r.name, render: (r) => <Identity name={r.name} hue={r.hue} sub={r.hq} size="sm" href={r.href} /> },
  { key: "oneLiner", label: "What they build", clip: true, render: (r) => <Text tone="text2">{r.oneLiner}</Text> },
  { key: "stage", label: "Round", sort: (r) => STAGES.indexOf(r.stage), render: (r) => <StageBadge stage={r.stage} /> },
  { key: "valuation", label: "Valuation", numeric: true, strong: true, sort: (r) => r.valuation ?? -1, render: (r) => (r.valuation ? money(r.valuation) : <Text tone="faint">Undisclosed</Text>) },
  { key: "raised", label: "Raised", numeric: true, muted: true, sort: (r) => r.raised, render: (r) => money(r.raised) },
];

export function StartupTable({ rows, label }: { rows: StartupRow[]; label: string }) {
  return <DataTable label={label} columns={COLUMNS} rows={rows} free initialSort={{ key: "valuation", dir: "desc" }} rowHref={(r) => r.href} />;
}
