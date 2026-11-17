import { DateGroup } from "@/design/ui-blocks";
import { ArcGauge, Barcode, DotBurst, Figure } from "@/design/ui-data";
import { Banded, InkCenter, InkPanel } from "@/design/ui-page";
import { Between, Delta, Grid, Pill, Stack, Text } from "@/design/ui";
import { deals } from "./data";
import { Group, Specimen } from "./specimen";

const WEEKS = [14, 18, 11, 22, 25, 19, 31, 28, 24, 35, 30, 27, 38, 33, 29, 41, 36, 44, 39, 47, 42, 51, 46, 55];

export function Signatures() {
  return (
    <Group id="signatures" index="02" title="Signatures">
      <Grid min="md">
        <Specimen name="InkPanel · DotBurst · coral foot">
          <InkPanel foot={[{ value: "128", label: "Rounds" }, { value: "$31", unit: "M", label: "Median" }, { value: "6", label: "New unicorns" }]}>
            <Between>
              <Stack gap={1}>
                <Text size="h2" tone="onInk">Capital this week</Text>
                <Text size="small" tone="onInkMuted">Compared to last week</Text>
              </Stack>
              <Delta value={12} pill onAccent />
            </Between>
            <InkCenter>
              <DotBurst values={WEEKS}>
                <Figure value="$4.2B" size="num" onInk center />
              </DotBurst>
            </InkCenter>
          </InkPanel>
        </Specimen>

        <Specimen name="Banded · ArcGauge · Barcode">
          <Banded
            band={
              <>
                <Text size="lead" tone="onInk">Q4 2026</Text>
                <Text size="small" tone="onInkMuted">Day 48 of 92</Text>
              </>
            }
          >
            <Between>
              <Text weight="medium">Rounds this quarter</Text>
              <Pill tone="info">+ 12%</Pill>
            </Between>
            <ArcGauge value={0.78} split={0.42}>
              <Figure value="1,284" size="num" label="vs 1,146 in Q3" center />
            </ArcGauge>
            <Stack gap={2}>
              <Between>
                <Text tone="text2">Equity</Text>
                <Pill tone="positive">68%</Pill>
              </Between>
              <Between>
                <Text tone="text2">Venture debt</Text>
                <Pill tone="negative">24%</Pill>
              </Between>
            </Stack>
            <Barcode values={deals(9)} axis={["Oct 1", "Nov 17"]} />
          </Banded>
        </Specimen>

        <Specimen name="DateGroup · upcoming closes">
          <Stack gap={2}>
            <DateGroup day={18} month="Nov" items={[{ time: "9 am", title: "Lumenwork", sub: "Series C close", href: "#lumenwork" }, { time: "2 pm", title: "Halyard Robotics", sub: "Demo day", href: "#halyard" }]} />
            <DateGroup day={19} month="Nov" items={[{ time: "10 am", title: "Verdance Bio", sub: "Seed extension", href: "#verdance" }]} />
            <DateGroup day={21} month="Nov" items={[{ time: "4 pm", title: "Rampart Systems", sub: "DoD award", href: "#rampart" }, { time: "6 pm", title: "Cortex Arc", sub: "Pre-seed close", href: "#cortex-arc" }]} />
          </Stack>
        </Specimen>
      </Grid>
    </Group>
  );
}
