import { BarChart, Heatmap, LineChart, Meter, ShareBars, Treemap } from "@/design/ui-data";
import { Card, CardHead } from "@/design/ui-page";
import { Grid, Pill, Row, Stack, Text } from "@/design/ui";
import { Segmented } from "@/design/interactive";
import { CAPITAL_2025, CAPITAL_2026, HEAT, HEAT_ROWS, MONTHS, SECTORS } from "./data";
import { Group, Specimen } from "./specimen";

const usdB = (n: number) => `$${n.toFixed(n >= 10 ? 0 : 1)}B`;

export function Charts() {
  return (
    <Group id="charts" index="06" title="Charts">
      <Grid min="lg">
        <Specimen name="LineChart">
          <Card>
            <CardHead title="Capital raised" sub="Monthly, all sectors" end={<Segmented label="Range" options={["12M", "24M", "5Y"] as const} />} />
            <Row gap={3}>
              <Pill tone="ink" dot>2026</Pill>
              <Pill tone="outline" dot>2025</Pill>
            </Row>
            <LineChart
              series={[
                { name: "2026", values: CAPITAL_2026, tone: "ink", area: true },
                { name: "2025", values: CAPITAL_2025, tone: "muted" },
              ]}
              xLabels={["Dec", "Mar", "Jun", "Sep", "Nov"]}
              yFormat={(n) => `$${n.toFixed(0)}B`}
            />
          </Card>
        </Specimen>
        <Specimen name="BarChart">
          <Card>
            <CardHead title="Rounds by stage" sub="Last 90 days" />
            <BarChart
              showValues
              data={[
                { label: "Pre-seed", value: 412 },
                { label: "Seed", value: 538, tone: "accent" },
                { label: "A", value: 296, tone: "on" },
                { label: "B", value: 141, tone: "on" },
                { label: "C", value: 63, tone: "on" },
                { label: "D+", value: 29, tone: "on" },
              ]}
            />
          </Card>
        </Specimen>
        <Specimen name="Heatmap">
          <Card>
            <CardHead title="Deals by sector" sub="Per month, trailing year" />
            <Heatmap rows={HEAT_ROWS} cols={MONTHS} values={HEAT} />
          </Card>
        </Specimen>
        <Specimen name="Treemap">
          <Card>
            <CardHead title="Capital by sector" sub="Raised, 12 mo" />
            <Treemap items={SECTORS.map((s) => ({ name: s.name, value: s.raw, tone: s.tone }))} format={usdB} />
          </Card>
        </Specimen>
        <Specimen name="ShareBars">
          <Card>
            <CardHead title="Most active leads" sub="Rounds led, 12 mo" />
            <ShareBars
              data={[
                { label: "Northgate Ventures", value: 48, accent: true },
                { label: "Signal Hill", value: 41 },
                { label: "Parcel Capital", value: 33 },
                { label: "Arbor Fund", value: 27 },
                { label: "Outpost VC", value: 19 },
              ]}
            />
          </Card>
        </Specimen>
        <Specimen name="Meter">
          <Card>
            <CardHead title="Round mix" sub="Share of capital, Q4" />
            <Meter parts={[{ label: "Equity", value: 68, tone: "ink" }, { label: "Venture debt", value: 24, tone: "accent" }, { label: "Grants", value: 8, tone: "sky" }]} />
            <Stack gap={1}>
              <Row gap={4} wrap>
                <Pill tone="ink" dot>Equity 68%</Pill>
                <Pill tone="accent" dot>Venture debt 24%</Pill>
                <Pill tone="info" dot>Grants 8%</Pill>
              </Row>
              <Text size="micro" tone="muted">$61.7B across 1,284 rounds</Text>
            </Stack>
          </Card>
        </Specimen>
      </Grid>
    </Group>
  );
}
