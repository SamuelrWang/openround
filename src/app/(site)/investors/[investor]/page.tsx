import { Suspense } from "react";
import { ExternalLink, Flag, Inbox, Pencil } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { editUrl, issueUrl } from "@/config";
import { getInvestor, getInvestors, INVESTOR_LABEL } from "@/data";
import { PortfolioTable } from "@/design/tracker-table";
import { ArticleList, day, EntityList, money, month, SourceList } from "@/design/ui-blocks";
import { Barcode, ShareBars } from "@/design/ui-data";
import { Card, CardHead, Crumbs, ExternalLinks, Facts, PageHead, PageLoading } from "@/design/ui-page";
import { Button, EmptyState, FirmTier, Logo, Page, Pill, Row, Split, Stack, StageBadge, Text } from "@/design/ui";

export async function generateStaticParams() {
  return (await getInvestors()).map((i) => ({ investor: i.slug }));
}

export async function generateMetadata({ params }: PageProps<"/investors/[investor]">): Promise<Metadata> {
  const r = await getInvestor((await params).investor);
  return { title: r ? `${r.investor.name} · Atlas` : "Not found" };
}

/** Deals per quarter from the first tracked deal to the last: the barcode motif. */
function quarters(dates: string[]) {
  const q = (d: string) => Number(d.slice(0, 4)) * 4 + Math.floor((Number(d.slice(5, 7) || 1) - 1) / 3);
  const keys = dates.map(q);
  const lo = Math.min(...keys);
  const hi = Math.max(...keys);
  return Array.from({ length: hi - lo + 1 }, (_, i) => keys.filter((k) => k === lo + i).length);
}

const PROGRAM_TYPES = new Set(["accelerator", "incubator", "studio"]);

/** The URL is read inside Suspense, so the shared App Shell stays URL-independent (Partial Prefetching). */
export default function InvestorPage({ params }: PageProps<"/investors/[investor]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <InvestorPageContent params={params} />
    </Suspense>
  );
}

async function InvestorPageContent({ params }: { params: PageProps<"/investors/[investor]">["params"] }) {
  const p = await getInvestor((await params).investor);
  if (!p) notFound();
  const { investor: i } = p;
  const companies = new Set(p.deals.map((d) => d.startup.slug)).size;
  const leads = p.deals.filter((d) => d.lead).length;
  const first = p.deals.length ? p.deals[p.deals.length - 1].round.date : "";
  const isProgram = PROGRAM_TYPES.has(p.type);
  const file = `data/investors/${i.slug}.yaml`;
  const host = p.links.website ? new URL(p.links.website).host.replace(/^www\./, "") : "";

  return (
    <Page>
      <Crumbs items={[{ label: "Investors", href: "/investors" }, { label: i.name }]} />
      <PageHead
        lead={<Logo name={i.name} hue={i.hue} size="lg" src={i.logo} />}
        title={i.name}
        sub={[INVESTOR_LABEL[p.type], p.hq, p.founded && `Founded ${p.founded}`].filter(Boolean).join(" · ")}
        end={host || p.tier ? <><FirmTier tier={p.tier} />{host && <Button href={p.links.website} icon={ExternalLink}>{host}</Button>}</> : undefined}
      />
      <ExternalLinks label="Links" links={[{ label: "X", href: p.links.x }, { label: "LinkedIn", href: p.links.linkedin }, { label: "YouTube", href: p.links.youtube }]} />

      <Split asideFirst>
        <Stack gap={4}>
          {(p.deals.length > 0 || !isProgram) && (
            <Card flush>
              <CardHead pad title="Portfolio" sub={p.deals.length ? `${companies} ${companies === 1 ? "company" : "companies"} · ${p.deals.length} ${p.deals.length === 1 ? "round" : "rounds"}${leads ? ` · led ${leads}` : ""}` : undefined} />
              {p.deals.length ? (
                <PortfolioTable
                  label={`${i.name} portfolio`}
                  rows={p.deals.map((d) => ({ id: d.round.id, name: d.startup.name, hue: d.startup.hue, logo: d.startup.logo, href: `/s/${d.startup.slug}`, category: d.startup.category.name, round: d.round.round, date: month(d.round.date), dateKey: d.round.date, amount: d.round.amount, lead: d.lead }))}
                />
              ) : (
                <EmptyState icon={Inbox} title="No tracked rounds yet" />
              )}
            </Card>
          )}

          {isProgram && (
            <Card>
              <CardHead title="Alumni in the tracker" sub={p.alumni.length ? `${p.alumni.length}` : undefined} />
              <EntityList
                empty="No tracked alumni yet"
                items={p.alumni.map((a) => ({ name: a.startup.name, href: `/s/${a.startup.slug}`, hue: a.startup.hue, logo: a.startup.logo, sub: a.startup.oneLiner, end: <Row gap={1}><Pill tone="info">{a.batch || a.year}</Pill><StageBadge stage={a.startup.stage} /></Row> }))}
              />
            </Card>
          )}

          {p.deals.length >= 6 && (
            <Card>
              <CardHead title="Activity" sub="Tracked rounds per quarter" />
              <Barcode values={quarters(p.deals.map((d) => d.round.date))} size="lg" hotFrom={Math.max(0, quarters(p.deals.map((d) => d.round.date)).length - 4)} axis={[month(first), month(p.deals[0].round.date)]} />
            </Card>
          )}

          {p.coinvestors.length > 0 && (
            <Card>
              <CardHead title="Co-investors" sub="Most rounds together" />
              <EntityList items={p.coinvestors.slice(0, 8).map((c) => ({ name: c.investor.name, href: c.investor.href, hue: c.investor.hue, logo: c.investor.logo, face: c.investor.type === "person", sub: INVESTOR_LABEL[c.investor.type], end: <Text size="small" tone="muted">{`${c.count} ${c.count === 1 ? "round" : "rounds"}`}</Text> }))} />
            </Card>
          )}

          {p.media.length > 0 && (
            <Card>
              <CardHead title="News and media" />
              <ArticleList showType items={p.media.map((m) => ({ headline: m.title, url: m.url, outlet: m.outlet, date: day(m.date), type: m.type }))} />
            </Card>
          )}
        </Stack>

        <Stack gap={4}>
          {p.program && (
            <Card size="sm">
              <CardHead title="Program" end={p.program.applicationUrl ? <Button href={p.program.applicationUrl} size="sm" variant="primary" iconEnd={ExternalLink}>Apply</Button> : undefined} />
              <Facts items={[{ label: "Terms", value: p.program.terms, long: true }, ...(p.program.nextDeadline ? [{ label: "Next deadline", value: day(p.program.nextDeadline) }] : [])]} />
            </Card>
          )}

          {p.batches.length > 0 && (
            <Card size="sm">
              <CardHead title="Batches" />
              <Facts items={p.batches.map((b) => ({ label: b.name, value: [b.start && month(b.start), b.size && `${b.size} companies`].filter(Boolean).join(" · ") || "—" }))} />
            </Card>
          )}

          <Card size="sm">
            <CardHead title="Focus" sub={p.thesis ? undefined : "From tracked deals"} />
            {p.thesis && (
              <Facts
                items={[
                  ...(p.thesis.stages.length ? [{ label: "Stages", value: p.thesis.stages.join(", ") }] : []),
                  ...(p.thesis.checkMin !== null || p.thesis.checkMax !== null ? [{ label: "Check size", value: `${p.thesis.checkMin !== null ? money(p.thesis.checkMin) : "?"}–${p.thesis.checkMax !== null ? money(p.thesis.checkMax) : "?"}` }] : []),
                  ...(p.thesis.categories.length ? [{ label: "Stated focus", value: p.thesis.categories.map((c) => c.name).join(", ") }] : []),
                ]}
              />
            )}
            {p.categoryMix.length ? <ShareBars data={p.categoryMix.map((c, n) => ({ label: c.category.name, value: c.count, accent: n === 0 }))} /> : <Text size="small" tone="muted">No tracked companies yet</Text>}
          </Card>

          {p.funds.length > 0 && (
            <Card size="sm">
              <CardHead title="Funds" />
              <Facts items={p.funds.map((f) => ({ label: f.vintage ? `${f.name} · ${f.vintage}` : f.name, value: f.size !== null ? money(f.size) : "—" }))} />
            </Card>
          )}

          {p.team.length > 0 && (
            <Card size="sm">
              <CardHead title="Team" />
              <EntityList items={p.team.map((t) => ({ name: t.person.name, href: t.person.href, hue: t.person.hue, sub: t.role, face: true }))} />
            </Card>
          )}

          {p.exits.length > 0 && (
            <Card size="sm">
              <CardHead title="Exits" />
              <EntityList items={p.exits.map((s) => ({ name: s.name, href: `/s/${s.slug}`, hue: s.hue, logo: s.logo, end: <StageBadge stage={s.stage} /> }))} />
            </Card>
          )}

          <Card size="sm">
            <Facts
              items={[
                { label: "Type", value: INVESTOR_LABEL[p.type] },
                ...(p.hq ? [{ label: "HQ", value: p.hq }] : []),
                ...(p.aum !== null ? [{ label: "AUM", value: money(p.aum) }] : []),
                ...(first ? [{ label: "First tracked round", value: month(first) }] : []),
              ]}
            />
          </Card>

          <Card size="sm">
            <CardHead title="Sources" sub={`${p.sources.length}`} />
            <SourceList items={p.sources.map((x) => ({ title: x.title, url: x.url, meta: [x.publisher, `retrieved ${day(x.retrieved)}`].filter(Boolean).join(" · ") }))} />
            <Row gap={2} wrap>
              <Button href={editUrl(file)} size="sm" icon={Pencil}>Suggest an edit</Button>
              <Button href={issueUrl("correction.yml", { title: `Correction: ${i.name}`, page: `/investors/${i.slug}` })} size="sm" variant="ghost" icon={Flag}>Report an issue</Button>
            </Row>
          </Card>
        </Stack>
      </Split>
    </Page>
  );
}
