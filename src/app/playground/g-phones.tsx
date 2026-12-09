import { Grid } from "@/design/ui";
import { Group, Specimen } from "./specimen";
import p from "./playground.module.css";

/**
 * Live pages in a phone-wide frame (390 × 760), where the phone rules apply: the tab bar at the bottom, the
 * category tiles two up, tables as stacked rows under a row of sort chips, chip rows and segmented controls on
 * one sideways-scrolling line, the main column before the side rail, the key hints gone on touch.
 */
const PAGES: [string, string][] = [
  ["Home · tab bar, two-up category tiles", "/"],
  ["Category · chips and filters on one sideways line, startups as stacked rows", "/c/ai-infrastructure"],
  ["Dossier · Split lead: the headline number, then the main column, then the rail", "/s/anthropic"],
  ["Investor · tabs first, the rail after them", "/investors/sequoia-capital"],
  ["People · sort chips, each number after its label", "/people"],
  ["Investors · latest rounds as a sideways strip, type Segmented scrolls, firms as stacked rows", "/investors"],
];

export function Phones() {
  return (
    <Group id="phones" index="11" title="Phones">
      <Grid min="lg">
        {PAGES.map(([name, src]) => (
          <Specimen key={src} name={name}>
            <iframe src={src} title={name} width={390} height={760} loading="lazy" className={p.phone} />
          </Specimen>
        ))}
      </Grid>
    </Group>
  );
}
