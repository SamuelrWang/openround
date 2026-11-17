import { getCategories, getStartup, startupsIn, summarize } from "@/data";
import { StartupTable } from "@/design/tracker-table";
import { CategoryCard, money } from "@/design/ui-blocks";
import { Card, ChipLinks, Crumbs, Facts, PageHead } from "@/design/ui-page";
import { Button, Grid, Logo, Prose, Stack } from "@/design/ui";
import { ExternalLink } from "lucide-react";
import { Group, Specimen } from "./specimen";

export function Tracker() {
  const cats = getCategories().slice(0, 3).map(summarize);
  const s = getStartup("lumenwork")!;
  return (
    <Group id="tracker" index="09" title="Tracker pages">
      <Specimen name="Crumbs · PageHead">
        <Stack gap={4}>
          <Crumbs items={[{ label: "Categories", href: "/" }, { label: "Inference", href: "/c/inference" }, { label: s.name }]} />
          <PageHead lead={<Logo name={s.name} hue={s.hue} size="lg" />} title={s.name} sub={s.oneLiner} end={<Button href={s.website} icon={ExternalLink}>{s.website.replace("https://", "")}</Button>} />
        </Stack>
      </Specimen>
      <Specimen name="ChipLinks · categories">
        <ChipLinks label="Categories" items={getCategories().map((c, i) => ({ label: c.name, href: `/c/${c.slug}`, on: i === 0, count: startupsIn(c.slug).length }))} />
      </Specimen>
      <Specimen name="CategoryCard">
        <Grid min="sm">
          {cats.map((c) => (
            <CategoryCard key={c.category.slug} name={c.category.name} label={c.category.label} href={`/c/${c.category.slug}`} count={c.count} raised={c.raised} mix={c.mix} top={c.top.map((x) => ({ name: x.name, hue: x.hue }))} />
          ))}
        </Grid>
      </Specimen>
      <Specimen name="StartupTable · rows open the dossier">
        <Card flush>
          <StartupTable label="Neurotech startups" rows={startupsIn("neurotech").map((x) => ({ id: x.slug, name: x.name, hue: x.hue, hq: x.hq, oneLiner: x.oneLiner, stage: x.stage, valuation: x.valuation, raised: x.raised, href: `/s/${x.slug}` }))} />
        </Card>
      </Specimen>
      <Grid min="lg">
        <Specimen name="Prose">
          <Card>
            <Prose paragraphs={s.description} />
          </Card>
        </Specimen>
        <Specimen name="Facts">
          <Card size="sm">
            <Facts items={[{ label: "Founded", value: s.founded }, { label: "HQ", value: s.hq }, { label: "Last round", value: money(s.rounds[0].amount) }]} />
          </Card>
        </Specimen>
      </Grid>
    </Group>
  );
}
