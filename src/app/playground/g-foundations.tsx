import { Card } from "@/design/ui-page";
import { Between, Grid, Stack, Text } from "@/design/ui";
import p from "./playground.module.css";
import { Group, Specimen } from "./specimen";

const SWATCHES = [
  ["page", "--page", "#EAEAE4"],
  ["surface", "--surface", "#F9F9F7"],
  ["well", "--well", "#EEEEE9"],
  ["well-strong", "--well-strong", "#E3E3DD"],
  ["line", "--line", "#DCDCD5"],
  ["ink", "--ink", "#455754"],
  ["ink-2", "--ink-2", "#536661"],
  ["ink-3", "--ink-3", "#8A9A96"],
  ["accent", "--accent", "#FD6960"],
  ["accent-tint", "--accent-tint", "#FBD8D2"],
  ["primary", "--primary", "#2A2A27"],
  ["text", "--text", "#1C1C1A"],
  ["muted", "--muted", "#84847E"],
  ["positive-fill", "--positive-fill", "#75E45E"],
  ["info-fill", "--info-fill", "#5ACCF3"],
  ["negative-fill", "--negative-fill", "#EDA893"],
] as const;

const TYPE = [
  ["display · 72 / 300", "display", "73K"],
  ["num · 44 / 300", "num", "$18.4B"],
  ["h1 · 34", "h1", "Sectors"],
  ["h2 · 26", "h2", "Inference"],
  ["h3 · 19 / 500", "h3", "Funding rounds"],
  ["lead · 16", "lead", "Lumenwork raised $120M"],
  ["body · 14", "body", "Series B · San Francisco · 146 people"],
  ["small · 12.5", "small", "Compared to last quarter"],
  ["micro · 11", "micro", "Raised, 12 mo"],
] as const;

const RADII = [
  ["panel 32", "var(--r-panel)"],
  ["card 24", "var(--r-card)"],
  ["well 18", "var(--r-well)"],
  ["tile 14", "var(--r-tile)"],
  ["small 10", "var(--r-small)"],
  ["pill", "var(--r-pill)"],
] as const;

export function Foundations() {
  return (
    <Group id="foundations" index="01" title="Foundations">
      <Specimen name="Palette · sampled from the reference">
        <div className={p.swatches}>
          {SWATCHES.map(([name, token, hex]) => (
            <div key={token} className={p.swatch}>
              <span className={p.chip} style={{ background: `var(${token})` }} />
              <Text size="small" weight="medium">{name}</Text>
              <Text size="micro" tone="muted">{hex}</Text>
            </div>
          ))}
        </div>
      </Specimen>
      <Grid min="lg">
        <Specimen name="Type · Figtree, tabular numerals">
          <Card size="sm">
            <div>
              {TYPE.map(([label, size, sample]) => (
                <div key={label} className={p.typeRow}>
                  <Text size="micro" tone="muted">{label}</Text>
                  <Text size={size} truncate>{sample}</Text>
                  <span />
                </div>
              ))}
            </div>
          </Card>
        </Specimen>
        <Stack gap={5}>
          <Specimen name="Radii · every length × --u">
            <div className={p.radii}>
              {RADII.map(([label, r]) => (
                <span key={label} className={p.radius} style={{ borderRadius: r }}>{label}</span>
              ))}
            </div>
          </Specimen>
          <Specimen name="Numerals · tabular">
            <Card size="sm">
              <Stack gap={1}>
                {[["Fennic Fusion", "$1,320.0M"], ["Kiln Compute", "$640.0M"], ["Synapse Forge", "$48.0M"], ["Cortex Arc", "$3.0M"]].map(([n, v]) => (
                  <Between key={n}>
                    <Text tone="text2">{n}</Text>
                    <Text size="lead">{v}</Text>
                  </Between>
                ))}
              </Stack>
            </Card>
          </Specimen>
        </Stack>
      </Grid>
    </Group>
  );
}
