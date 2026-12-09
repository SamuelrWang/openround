import { Suspense } from "react";
import type { Metadata } from "next";
import { getCategories, latestRounds } from "@/data";
import { firmRows } from "@/data/directory";
import { FIRST_ROWS, sectorCounts } from "@/data/rows";
import { InvestorExplorer } from "@/design/directory";
import { money, month, RoundTile } from "@/design/ui-blocks";
import { Card, PageHead, PageLoading, SectionHead } from "@/design/ui-page";
import { Grid, Page, Stack } from "@/design/ui";

export const metadata: Metadata = { title: "Investors", description: "Venture funds, corporate investors, accelerators and angels behind venture-backed startups: what each one backs, leads and exits, from sourced funding rounds." };

/** Latest rounds up top (who just raised, and who led), then every firm. Explorer filters live in the URL, so it reads it inside Suspense and the page shell stays static. */
export default async function InvestorsIndex() {
  const [rows, categories, rounds] = await Promise.all([firmRows(), getCategories(), latestRounds(10)]);
  return (
    <Page>
      <PageHead title="Investors" sub="Who backs the startups here, and what they just led" />
      <Stack gap={4}>
        <SectionHead title="Latest rounds" />
        <Grid min="sm" phone="strip">
          {rounds.map(({ startup: s, round: r }) => {
            const leads = r.participants.filter((p) => p.lead);
            const shown = (leads.length ? leads : r.participants).slice(0, 2);
            return (
              <RoundTile
                key={r.id}
                name={s.name}
                hue={s.hue}
                logo={s.logo}
                href={`/s/${s.slug}`}
                sub={s.category.name}
                round={r.round}
                amount={r.amount !== null ? money(r.amount) : "Undisclosed"}
                date={month(r.date)}
                investors={shown.map((p) => ({ name: p.investor.name, href: p.investor.href, kind: p.investor.type }))}
                more={r.participants.length - shown.length}
              />
            );
          })}
        </Grid>
      </Stack>
      <Card flush>
        <Suspense fallback={<PageLoading />}>
          <InvestorExplorer label="Investors" first={rows.slice(0, FIRST_ROWS)} total={rows.length} src="/rows/investors.json" sectors={sectorCounts(rows)} categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} />
        </Suspense>
      </Card>
    </Page>
  );
}
