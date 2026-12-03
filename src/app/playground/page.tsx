import type { Metadata } from "next";
import { Bell } from "lucide-react";
import { TopNav } from "@/design/ui-page";
import { IconButton, Logo, Page, SearchField, Stack, Text } from "@/design/ui";
import { Cards } from "./g-cards";
import { Charts } from "./g-charts";
import { Controls } from "./g-controls";
import { Foundations } from "./g-foundations";
import { Lists } from "./g-lists";
import { Signatures } from "./g-signatures";
import { States } from "./g-states";
import { TableGroup } from "./g-table";
import { Tracker } from "./g-tracker";
import p from "./playground.module.css";

export const metadata: Metadata = { title: "Design playground", robots: { index: false, follow: false } };

const TOC = [
  ["foundations", "Foundations"],
  ["signatures", "Signatures"],
  ["controls", "Controls"],
  ["table", "Table"],
  ["cards", "Cards"],
  ["charts", "Charts"],
  ["lists", "Lists"],
  ["states", "States"],
  ["tracker", "Tracker"],
] as const;

export default function Playground() {
  return (
    <>
      <TopNav
        brand="Openround"
        links={[
          { label: "Categories", href: "/" },
          { label: "Playground", href: "/playground", on: true },
        ]}
        search={<SearchField placeholder="Search companies, investors" />}
        end={
          <>
            <IconButton icon={Bell} label="Alerts" variant="ghost" />
            <Logo name="Alex Rivera" hue="coral" face />
          </>
        }
      />
      <Page>
        <div className={p.hero}>
          <Stack gap={1}>
            <Text as="h1" size="h1">Design playground</Text>
            <Text tone="muted">Every component, one scale</Text>
          </Stack>
          <nav className={p.toc} aria-label="Sections">
            {TOC.map(([id, label]) => (
              <a key={id} href={`#${id}`} className={p.tocLink}>
                {label}
              </a>
            ))}
          </nav>
        </div>
        <Foundations />
        <Signatures />
        <Controls />
        <TableGroup />
        <Cards />
        <Charts />
        <Lists />
        <States />
        <Tracker />
      </Page>
    </>
  );
}
