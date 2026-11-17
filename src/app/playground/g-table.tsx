"use client";

import { Download, SlidersHorizontal } from "lucide-react";
import { ChipGroup, DataTable, Pagination, Segmented, StarToggle, type Column } from "@/design/interactive";
import { money, type Company } from "@/design/ui-blocks";
import { Sparkline } from "@/design/ui-data";
import { Card, CardBar, CardHead } from "@/design/ui-page";
import { AvatarStack, Button, Delta, Identity, Row, SearchField, StageBadge, STAGES, Text } from "@/design/ui";
import { COMPANIES, SECTORS } from "./data";
import { Group, Specimen } from "./specimen";

const COLUMNS: Column<Company>[] = [
  { key: "watch", label: "", render: (c) => <StarToggle name={c.name} initial={c.watched} /> },
  { key: "name", label: "Company", sort: (c) => c.name, render: (c) => <Identity name={c.name} hue={c.hue} sub={`${c.sector} · ${c.city}`} size="sm" href={`#${c.id}`} /> },
  { key: "stage", label: "Stage", sort: (c) => STAGES.indexOf(c.stage), render: (c) => <StageBadge stage={c.stage} /> },
  { key: "raised", label: "Raised", numeric: true, strong: true, sort: (c) => c.raised, render: (c) => money(c.raised) },
  { key: "last", label: "Last round", numeric: true, sort: (c) => c.lastRound.amount, render: (c) => (
    <>
      {money(c.lastRound.amount)} <Text size="small" tone="muted">{c.lastRound.date}</Text>
    </>
  ) },
  { key: "valuation", label: "Valuation", numeric: true, muted: true, sort: (c) => c.valuation ?? 0, render: (c) => (c.valuation ? money(c.valuation) : "—") },
  { key: "headcount", label: "People", numeric: true, sort: (c) => c.headcount, render: (c) => c.headcount.toLocaleString("en-US") },
  { key: "growth", label: "90d", numeric: true, sort: (c) => c.growth, render: (c) => <Delta value={c.growth} /> },
  { key: "trend", label: "Trend", render: (c) => <Sparkline values={c.trend} /> },
  { key: "investors", label: "Investors", render: (c) => <AvatarStack people={c.investors} max={3} /> },
];

export function TableGroup() {
  return (
    <Group id="table" index="04" title="Companies table">
      <Specimen name="FilterBar · DataTable (sortable, sticky header) · Pagination">
        <Card flush>
          <CardHead pad title="Companies" sub="1,325 tracked · updated 4 min ago" end={<><Button size="sm" icon={SlidersHorizontal}>Columns</Button><Button size="sm" icon={Download}>Export</Button></>} />
          <CardBar>
            <ChipGroup label="Sectors" options={SECTORS.map((s) => ({ label: s.name }))} />
          </CardBar>
          <CardBar>
            <Row gap={3} wrap>
              <Segmented label="Stage" options={["Any stage", "Early", "Growth", "Late"] as const} />
              <Segmented label="Period" options={["30D", "90D", "1Y"] as const} />
            </Row>
            <SearchField placeholder="Filter by name or investor" kbd="" />
          </CardBar>
          <DataTable label="Companies" columns={COLUMNS} rows={COMPANIES} initialSort={{ key: "raised", dir: "desc" }} />
          <CardBar line>
            <Text size="small" tone="muted">1–14 of 1,325</Text>
            <Pagination pages={95} />
          </CardBar>
        </Card>
      </Specimen>
    </Group>
  );
}
