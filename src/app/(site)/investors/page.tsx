import type { Metadata } from "next";
import { getInvestor, getInvestors, getPeople, INVESTOR_LABEL } from "@/data";
import { EntityList } from "@/design/ui-blocks";
import { Card, CardHead, PageHead } from "@/design/ui-page";
import { Grid, Page, Text } from "@/design/ui";

export const metadata: Metadata = { title: "Investors and people · Atlas" };

export default async function InvestorsIndex() {
  const [orgs, people] = await Promise.all([getInvestors(), getPeople()]);
  const profiles = (await Promise.all(orgs.map((o) => getInvestor(o.slug)))).filter((p) => p !== undefined);
  profiles.sort((a, b) => b.deals.length - a.deals.length || a.investor.name.localeCompare(b.investor.name));
  return (
    <Page>
      <PageHead title="Investors and people" sub={`${orgs.length} investors · ${people.length} people`} />
      <Grid min="lg">
        <Card>
          <CardHead title="Investors" sub="By tracked rounds" />
          <EntityList items={profiles.map((p) => ({ name: p.investor.name, href: p.investor.href, hue: p.investor.hue, logo: p.investor.logo, sub: INVESTOR_LABEL[p.type], end: <Text size="small" tone="muted">{p.deals.length ? `${p.deals.length} ${p.deals.length === 1 ? "round" : "rounds"}` : p.alumni.length ? `${p.alumni.length} alumni` : "—"}</Text> }))} />
        </Card>
        <section id="people">
          <Card>
            <CardHead title="People" />
            <EntityList items={people.map((p) => ({ name: p.name, href: `/people/${p.slug}`, hue: p.hue, sub: p.headline, face: true }))} />
          </Card>
        </section>
      </Grid>
    </Page>
  );
}
