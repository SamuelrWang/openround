import { Footer } from "@/design/ui-page";
import { Grid } from "@/design/ui";
import { Group, Specimen } from "./specimen";
import p from "./playground.module.css";

/**
 * Live share images, each a kind of page with different data. Next names an image route inside a route group
 * `opengraph-image-<hash of its folder>` (next/dist/lib/metadata/get-metadata-route), so these are the URLs the
 * pages' og:image tags carry; moving a route changes its hash.
 */
const OG = { startup: "opengraph-image-1rh4t9", investor: "opengraph-image-1kn7hh", person: "opengraph-image-o04b4c", category: "opengraph-image-eodzap" };
const SHARE: [string, string][] = [
  ["Site · every page without its own", "/opengraph-image"],
  ["Startup · priced round", `/s/anthropic/${OG.startup}`],
  ["Startup · stated valuation, unnamed last round", `/s/1047-games/${OG.startup}`],
  ["Startup · raised, no valuation", `/s/10x-science/${OG.startup}`],
  ["Startup · acquired", `/s/aerodome/${OG.startup}`],
  ["Startup · no funding known: no panel", `/s/9-mothers/${OG.startup}`],
  ["Startup · discovered", `/s/1balance/${OG.startup}`],
  ["Startup · long name", `/s/commonwealth-fusion-systems/${OG.startup}`],
  ["Investor", `/investors/sequoia-capital/${OG.investor}`],
  ["Person", `/people/dario-amodei/${OG.person}`],
  ["Category", `/c/ai-infrastructure/${OG.category}`],
];

export function Site() {
  return (
    <Group id="site" index="10" title="Footer and share images">
      <Specimen name="Footer · every page">
        <Footer
          brand="Openround"
          links={[
            { label: "Categories", href: "#site" },
            { label: "Investors", href: "#site" },
            { label: "People", href: "#site" },
            { label: "Contribute", href: "#site" },
            { label: "MCP server", href: "#site" },
            { label: "GitHub", href: "#site", external: true },
          ]}
          legal={[
            { label: "Data CC BY 4.0", href: "#site", external: true },
            { label: "Privacy", href: "#site" },
            { label: "Terms", href: "#site" },
          ]}
          note="Data updated Dec 5, 2026"
        />
      </Specimen>
      <Grid min="md">
        {SHARE.map(([name, src]) => (
          <Specimen key={src} name={`Share image · ${name}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the live image route, scaled down */}
            <img src={src} alt="" width={1200} height={630} loading="lazy" className={p.share} />
          </Specimen>
        ))}
      </Grid>
    </Group>
  );
}
