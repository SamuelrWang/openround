import { getCategories, getStartups, latestRounds, summarize } from "@/data";
import { SITE_NAME } from "@/config";
import { SearchBox } from "@/design/search";
import { ConnectCard } from "@/design/connect";
import { mcpSnippets } from "@/mcp/snippets";
import { CategoryCard, money, month } from "@/design/ui-blocks";
import { DotBurst } from "@/design/ui-data";
import { Card, CardHead, ChipLinks, Hero, List, ListRow, SectionHead, ValueCol } from "@/design/ui-page";
import { Grid, Identity, Page, Pill, Stack, StageBadge, Text } from "@/design/ui";

/** Rounds per month over the 24 months up to the newest round in the data, oldest first: the hero's dot burst. */
function rhythm(dates: string[]) {
  const last = dates.reduce((a, c) => (c > a ? c : a), "2000-01");
  const [y, m] = [Number(last.slice(0, 4)), Number(last.slice(5, 7) || 12)];
  return Array.from({ length: 24 }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - 23 + i, 1));
    const key = d.toISOString().slice(0, 7);
    return 1 + dates.filter((x) => x.startsWith(key)).length;
  });
}

export default async function Home() {
  const [categories, startups, rounds] = await Promise.all([getCategories(), getStartups(), latestRounds(8)]);
  const summaries = categories.map((c) => summarize(c, startups));
  const tracked = summaries.filter((c) => c.count > 0);
  const roundDates = startups.flatMap((s) => s.rounds.map((r) => r.date));

  return (
    <Page>
      <Hero
        eyebrow={<Pill tone="accent" size="md">{SITE_NAME}</Pill>}
        title="Every startup, round and open role, sourced."
        search={<SearchBox size="lg" primary placeholder="Search startups, investors, founders" />}
        chips={<ChipLinks onInk label="Tracked categories" items={tracked.map((c) => ({ label: c.category.name, href: `/c/${c.category.slug}`, count: c.count }))} />}
        art={<DotBurst values={rhythm(roundDates)} />}
        foot={<ConnectCard title="Search from your agent" badge={<Pill tone="black">MCP</Pill>} snippets={mcpSnippets()} />}
      />

      <Stack gap={4}>
        <SectionHead title="Categories" count={`${startups.length.toLocaleString("en-US")} startups · ${startups.filter((s) => s.tier === "tracked").length} tracked`} />
        <Grid min="sm">
          {tracked.map((c) => (
            <CategoryCard key={c.category.slug} name={c.category.name} label={c.category.label} href={`/c/${c.category.slug}`} count={c.count} tracked={c.tracked} raised={c.raised} mix={c.mix} top={c.top.map((s) => ({ name: s.name, hue: s.hue, logo: s.logo }))} />
          ))}
        </Grid>
      </Stack>

      <Card flush>
        <CardHead pad title="Latest rounds" />
        <List>
          {rounds.map(({ startup: s, round: r }) => (
            <ListRow key={r.id} href={`/s/${s.slug}`} end={<><StageBadge stage={r.round} /><ValueCol value={r.amount !== null ? money(r.amount) : "—"} sub={<Text size="micro" tone="muted">{month(r.date)}</Text>} /></>}>
              <Identity name={s.name} hue={s.hue} logo={s.logo} sub={s.oneLiner} size="sm" />
            </ListRow>
          ))}
        </List>
      </Card>

      <section id="categories">
        <Stack gap={4}>
          <SectionHead title="All categories" count={categories.length} />
          <ChipLinks label="All categories" items={summaries.map((c) => ({ label: c.category.name, href: `/c/${c.category.slug}`, count: c.count }))} />
        </Stack>
      </section>
    </Page>
  );
}
