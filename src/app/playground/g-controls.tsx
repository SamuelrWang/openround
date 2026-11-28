import { Bell, Download, Filter, Plus, SlidersHorizontal, Star, X } from "lucide-react";
import { ChipGroup, Pagination, SaveToggle, Segmented, StarToggle, Tabs } from "@/design/interactive";
import { Card } from "@/design/ui-page";
import { Button, Delta, Grid, IconButton, ProfileLinks, Identity, Logo, AvatarStack, Pill, Row, SearchField, StageBadge, STAGES, Text, Tooltip } from "@/design/ui";
import { SECTORS } from "./data";
import { Group, Specimen } from "./specimen";
import { MultiSelectDemo } from "./multi-select-demo";

export function Controls() {
  return (
    <Group id="controls" index="03" title="Controls">
      <Grid min="lg">
        <Specimen name="Button">
          <Row wrap gap={2}>
            <Button variant="primary" icon={Plus}>Add to watchlist</Button>
            <Button variant="accent">Compare</Button>
            <Button icon={Download}>Export</Button>
            <Button variant="ghost">Reset</Button>
          </Row>
          <Row wrap gap={2}>
            <Button variant="primary" size="sm">Follow</Button>
            <Button size="sm" icon={SlidersHorizontal}>Columns</Button>
            <Button variant="primary" size="lg">View all 1,325</Button>
          </Row>
          <Row wrap gap={2}>
            <Button variant="primary" icon={Plus} disabled="Needs sign-in">Edit profile</Button>
            <Button size="sm" disabled="Sign-in not built yet">Continue with Google</Button>
            <Text size="micro" tone="muted">disabled · reason on hover</Text>
          </Row>
        </Specimen>
        <Specimen name="IconButton">
          <Row wrap gap={2}>
            <IconButton icon={Plus} label="Add" variant="primary" size="lg" />
            <IconButton icon={Filter} label="Filters" />
            <IconButton icon={Bell} label="Alerts" variant="ghost" />
            <IconButton icon={Star} label="Watch" size="sm" />
            <IconButton icon={X} label="Remove" size="sm" variant="ghost" />
          </Row>
          <Row gap={2}>
            <ProfileLinks name="Erik Bernhardsson" x="https://x.com/bernhardsson" linkedin="https://www.linkedin.com/" />
            <ProfileLinks name="Erik Bernhardsson" x="https://x.com/bernhardsson" size="md" />
            <Text size="micro" tone="muted">ProfileLinks · hidden when no URL</Text>
          </Row>
        </Specimen>
        <Specimen name="SearchField">
          <SearchField placeholder="Search 1,325 companies, investors" />
        </Specimen>
        <Specimen name="Tabs · one view at a time">
          <Tabs label="Firm view" tabs={[{ label: "Overview", content: <Text size="small" tone="muted">About, programs, activity, co-investors</Text> }, { label: "Portfolio", content: <Text size="small" tone="muted">Deals table, 20 per page</Text> }]} />
        </Specimen>
        <Specimen name="Segmented · ≤8 choices are buttons">
          <Row wrap gap={3}>
            <Segmented label="Period" options={["7D", "30D", "90D", "1Y", "All"] as const} />
            <Segmented label="View" options={["Table", "Cards", "Map"] as const} size="md" />
          </Row>
        </Specimen>
      </Grid>

      <Specimen name="Toolbar · FilterField + MultiSelect (checkbox dropdowns, one line)">
        <MultiSelectDemo />
      </Specimen>
      <Specimen name="ChipGroup · sectors">
        <ChipGroup label="Sectors" options={SECTORS.map((s) => ({ label: s.name, count: s.companies }))} initial={["Inference", "Compute"]} />
      </Specimen>

      <Grid min="lg">
        <Specimen name="StageBadge">
          <Row wrap gap={1}>
            {STAGES.map((s) => (
              <StageBadge key={s} stage={s} />
            ))}
          </Row>
        </Specimen>
        <Specimen name="Delta · Pill">
          <Row wrap gap={2}>
            <Delta value={38.2} />
            <Delta value={-4.8} />
            <Delta value={12} pill />
            <Delta value={-11.2} pill />
            <Pill tone="ink" dot>Hiring</Pill>
            <Pill tone="outline">Stealth</Pill>
            <Pill tone="black">Acquired</Pill>
            <Pill tone="info" size="md">+ 12%</Pill>
          </Row>
        </Specimen>
        <Specimen name="Logo · Identity · AvatarStack">
          <Card size="sm">
            <Row gap={2}>
              <Logo name="Lumenwork" size="sm" />
              <Logo name="Kiln Compute" hue="black" />
              <Logo name="Synapse Forge" hue="coral" size="lg" />
              <Logo name="Verdance Bio" hue="green" size="lg" />
            </Row>
            <Row gap={4} wrap>
              <Identity name="Lumenwork" sub="Inference · San Francisco" hue="ink" href="#lumenwork" end={<StageBadge stage="Series B" />} />
              <AvatarStack people={[{ name: "Northgate Ventures", hue: "ink" }, { name: "Signal Hill", hue: "black" }, { name: "Parcel Capital", hue: "coral" }, { name: "Arbor Fund", hue: "green" }, { name: "Kestrel Capital" }, { name: "Outpost VC" }]} />
            </Row>
          </Card>
        </Specimen>
        <Specimen name="SaveToggle · md in page heads · sm on rows">
          <Card size="sm">
            <Row gap={2} wrap>
              <SaveToggle name="Lumenwork" />
              <SaveToggle name="Kiln Compute" initial />
              <SaveToggle name="Lumenwork" size="sm" />
              <SaveToggle name="Kiln Compute" size="sm" initial />
            </Row>
          </Card>
        </Specimen>
        <Specimen name="StarToggle · Tooltip · Pagination">
          <Card size="sm">
            <Pagination pages={56} initial={4} />
            <Row gap={4} wrap>
              <Row gap={0}>
                <StarToggle name="Lumenwork" initial />
                <StarToggle name="Kiln Compute" />
              </Row>
              <Tooltip label="$120M Series B" sub="Oct 14, 2026 · Northgate" open below>
                <Text size="small" weight="medium">Last round</Text>
              </Tooltip>
            </Row>
          </Card>
        </Specimen>
      </Grid>
    </Group>
  );
}
