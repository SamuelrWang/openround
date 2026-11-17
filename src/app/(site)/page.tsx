import { getCategories, getStartups, latestRounds, summarize } from "@/data";
import { CategoryCard, money, month } from "@/design/ui-blocks";
import { Card, CardHead, List, ListRow, PageHead, ValueCol } from "@/design/ui-page";
import { Grid, Identity, Page, StageBadge, Text } from "@/design/ui";

export default function Home() {
  const categories = getCategories().map(summarize);
  const total = getStartups().length;
  return (
    <Page>
      <PageHead title="Startups" sub={`${total} companies across ${categories.length} categories`} />
      <Grid min="sm">
        {categories.map((c) => (
          <CategoryCard key={c.category.slug} name={c.category.name} label={c.category.label} href={`/c/${c.category.slug}`} count={c.count} raised={c.raised} mix={c.mix} top={c.top.map((s) => ({ name: s.name, hue: s.hue }))} />
        ))}
      </Grid>
      <Card flush>
        <CardHead pad title="Latest rounds" />
        <List>
          {latestRounds(8).map(({ startup: s, round: r }) => (
            <ListRow key={s.slug} href={`/s/${s.slug}`} end={<><StageBadge stage={r.stage} /><ValueCol value={money(r.amount)} sub={<Text size="micro" tone="muted">{month(r.date)}</Text>} /></>}>
              <Identity name={s.name} hue={s.hue} sub={s.oneLiner} size="sm" />
            </ListRow>
          ))}
        </List>
      </Card>
    </Page>
  );
}
