import { BarChart3, CircleAlert } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { statsKeyOk } from "@/analytics/key";
import { duration, multiDay, summary, summaryReady, visitorsLabel, visitorsValue, WINDOWS, type Summary } from "@/analytics/server";
import { day } from "@/design/dates";
import { Card, CardHead, Facts, List, ListRow, PageHead, PageLoading, TabLinks, ValueCol } from "@/design/ui-page";
import { EmptyState, Grid, Page, Stack, Text } from "@/design/ui";

export const metadata: Metadata = { title: "Stats", robots: { index: false, follow: false } };

/** Seconds: a sleeping database can take a while to answer (src/analytics/server.ts). */
export const maxDuration = 30;

const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

/**
 * Private site stats from the first-party analytics (src/analytics). 404 unless ?key= matches STATS_KEY: the proxy
 * answers with the 404 status, this page checks again. Never counted itself (src/analytics/beacon.tsx).
 */
export default function StatsPage({ searchParams }: PageProps<"/stats">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Stats searchParams={searchParams} />
    </Suspense>
  );
}

async function Stats({ searchParams }: { searchParams: PageProps<"/stats">["searchParams"] }) {
  // Request time only: the numbers are live and the summary call reads the clock.
  await connection();
  const q = await searchParams;
  const key = typeof q.key === "string" ? q.key : "";
  if (!statsKeyOk(key)) notFound();
  const win = WINDOWS.find((w) => w.id === q.w) ?? WINDOWS[1];
  const tabs = <TabLinks label="Window" tabs={WINDOWS.map((w) => ({ label: w.label, href: `/stats?${new URLSearchParams({ key, w: w.id })}`, on: w === win }))} />;

  let s: Summary | null = null;
  if (summaryReady()) {
    try {
      s = await summary(win.hours);
    } catch (e) {
      console.warn(e instanceof Error ? e.message : e);
    }
  }

  return (
    <Page>
      <PageHead title="Stats" sub={`Last ${win.label}`} end={tabs} />
      {!summaryReady() ? (
        <EmptyState as="h2" icon={BarChart3} title="Analytics not set up" sub="Set the Supabase URL and service key" />
      ) : !s ? (
        <EmptyState as="h2" icon={CircleAlert} title="Couldn't load stats" sub="Try again" />
      ) : (
        <Stack gap={4}>
          <Card>
            <CardHead title="Visits" />
            <Facts
              items={[
                { label: visitorsLabel(s.hours), value: num(visitorsValue(s)) },
                { label: "Visits", value: num(s.visits) },
                { label: "Page views", value: num(s.pageviews) },
                { label: "Time on site, average", value: duration(s.avg_time_ms) },
                { label: "Time on site, median", value: duration(s.median_time_ms) },
                { label: "Pages per visit", value: s.pages_per_visit.toFixed(1) },
                { label: "Visits past one page", value: `${Math.round(s.share_moving_on * 100)}%` },
              ]}
            />
          </Card>
          <Grid min="md">
            <Card flush>
              <CardHead pad title="Top pages" />
              <Rows empty="No page views" rows={s.top_paths.map((p) => ({ label: p.path, value: num(p.pageviews), sub: `${duration(p.pageviews ? p.time_ms / p.pageviews : 0)} each` }))} />
            </Card>
            <Card flush>
              <CardHead pad title="Referrers" />
              <Rows empty="No referrers" rows={s.top_referrers.map((r) => ({ label: r.referrer_host, value: num(r.visits) }))} />
            </Card>
            {multiDay(s.hours) && (
              <Card flush>
                <CardHead pad title="By day" />
                <Rows empty="No days" rows={[...s.daily].reverse().map((d) => ({ label: day(d.day), value: num(d.visitors), sub: `${num(d.visits)} visits` }))} />
              </Card>
            )}
            <Card flush>
              <CardHead pad title="Moves" />
              <Rows empty="No moves" rows={s.top_moves.map((m) => ({ label: `${m.from_path} → ${m.to_path}`, value: num(m.moves) }))} />
            </Card>
          </Grid>
        </Stack>
      )}
    </Page>
  );
}

function Rows({ rows, empty }: { rows: { label: string; value: string; sub?: string }[]; empty: string }) {
  if (!rows.length) return <EmptyState icon={BarChart3} title={empty} />;
  return (
    <List>
      {rows.map((r) => (
        <ListRow key={r.label} tight end={<ValueCol value={r.value} sub={r.sub && <Text size="small" tone="muted">{r.sub}</Text>} />}>
          <Text as="div" truncate>
            {r.label}
          </Text>
        </ListRow>
      ))}
    </List>
  );
}
