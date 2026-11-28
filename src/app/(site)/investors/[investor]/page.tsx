import { Suspense } from "react";
import { ExternalLink, FileCode, Flag, Inbox, Pencil } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { editUrl, issueUrl } from "@/config";
import { HistoryCard } from "../../_edit/history";
import { investorEditUrl } from "../../_edit/forms";
import { getInvestor, getInvestors, INVESTOR_LABEL } from "@/data";
import { SaveButton } from "@/design/saved";
import { PortfolioTable } from "@/design/tracker-table";
import { ArticleList, day, EntityList, money, month, SourceList } from "@/design/ui-blocks";
import { Barcode, ShareBars } from "@/design/ui-data";
import { Tabs } from "@/design/interactive";
import { Card, CardHead, Crumbs, ExternalLinks, Facts, List, ListRow, PageHead, PageLoading } from "@/design/ui-page";
import { Button, EmptyState, Logo, Page, Pill, Prose, Row, Split, Stack, StageBadge, Text } from "@/design/ui";

/** The 1,500 most active firms are built ahead; the rest render on first visit and are then cached. */
export async function generateStaticParams() {
  const profiles = (await Promise.all((await getInvestors()).map((i) => getInvestor(i.slug)))).filter((p) => p !== undefined);
  return profiles.sort((a, b) => b.deals.length + b.alumni.length - (a.deals.length + a.alumni.length)).slice(0, 1500).map((p) => ({ investor: p.investor.slug }));
}

export async function generateMetadata({ params }: PageProps<"/investors/[investor]">): Promise<Metadata> {
  const r = await getInvestor((await params).investor);
  return { title: r ? `${r.investor.name} · Openround` : "Not found" };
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
const PROGRAM_LABEL: Record<string, string> = { accelerator: "Accelerator", fellowship: "Fellowship", scout: "Scout program", course: "Course", residency: "Residency", grant: "Grant", studio: "Studio", other: "Program" };

/** The URL is read inside Suspense, so the shared App Shell stays URL-independent (Partial Prefetching). */
export default function InvestorPage({ params }: PageProps<"/investors/[investor]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <InvestorPageContent params={params} />
    </Suspense>
  );
}

const LEAD_LABEL: Record<string, string> = { leads: "Usually leads", "co-leads": "Co-leads", follows: "Follows on", "leads-or-follows": "Leads or follows" };
const range = (lo: number | null, hi: number | null) => (lo !== null || hi !== null ? `${lo !== null ? money(lo) : "?"} – ${hi !== null ? money(hi) : "?"}` : "");

async function InvestorPageContent({ params }: { params: PageProps<"/investors/[investor]">["params"] }) {
  const found = await getInvestor((await params).investor);
  if (!found) notFound();
  const p = found;
  const { investor: i } = p;
  const companies = new Set(p.deals.map((d) => d.startup.slug)).size;
  const leads = p.deals.filter((d) => d.lead).length;
  const first = p.deals.length ? p.deals[p.deals.length - 1].round.date : "";
  const isProgram = PROGRAM_TYPES.has(p.type);
  const file = `data/investors/${i.slug}.yaml`;
  const host = p.links.website ? new URL(p.links.website).host.replace(/^www\./, "") : "";
  const t = p.thesis;
  const check = t ? range(t.checkMin, t.checkMax) : "";
  const investFacts = [
    ...(check ? [{ label: "Check size", value: check }] : []),
    ...(t?.sweetSpot ? [{ label: "Sweet spot", value: t.sweetSpot }] : []),
    ...(t?.leadStyle || p.deals.length ? [{ label: "Lead or follow", value: [t?.leadStyle && LEAD_LABEL[t.leadStyle], p.deals.length && `led ${leads} of ${p.deals.length} tracked`].filter(Boolean).join(" · ") }] : []),
    ...(t?.stages.length ? [{ label: "Stages", value: <Row gap={1} wrap>{t.stages.map((x) => <StageBadge key={x} stage={x} />)}</Row>, long: true }] : []),
    ...(t?.sectors.length ? [{ label: "Sectors", value: <Row gap={1} wrap>{t.sectors.map((x) => <Pill key={x}>{x}</Pill>)}</Row>, long: true }] : []),
    ...(t?.geography ? [{ label: "Geography", value: t.geography }] : []),
    ...(p.pitch ? [{ label: "How to pitch", value: p.pitch.how, long: true }] : []),
  ];

  const overview = (
    <Stack gap={4}>
      {p.description.length > 0 && (
        <Card>
          <CardHead title="About" sub={[INVESTOR_LABEL[p.type], [p.hq, ...p.offices].filter(Boolean).join(", "), p.founded && `Founded ${p.founded}`].filter(Boolean).join(" · ")} />
          <Prose paragraphs={p.description} />
        </Card>
      )}

      {p.programs.length > 0 && (
        <Card>
          <CardHead title="Programs" sub={`${p.programs.length}`} />
          <List>
            {p.programs.map((pr) => (
              <ListRow key={pr.name} end={pr.url ? <Button href={pr.url} size="sm" iconEnd={ExternalLink}>Apply</Button> : undefined}>
                <Stack gap={1}>
                  <Row gap={2}>
                    <Text weight="semibold">{pr.name}</Text>
                    <Pill tone="info">{PROGRAM_LABEL[pr.kind] ?? pr.kind}</Pill>
                  </Row>
                  <Text size="small" tone="muted">{pr.about}</Text>
                  <Row gap={1} wrap>
                    {[pr.terms, pr.length, pr.cohort, pr.deadline && `Deadline: ${pr.deadline}`].filter(Boolean).map((x) => <Pill key={x} tone="outline">{x}</Pill>)}
                  </Row>
                </Stack>
              </ListRow>
            ))}
          </List>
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
  );

  const portfolio = (p.deals.length > 0 || !isProgram) && (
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
  );

  const alumni = isProgram && (
    <Card>
      <CardHead title="Alumni in the tracker" sub={p.alumni.length ? `${p.alumni.length}` : undefined} />
      <EntityList
        empty="No tracked alumni yet"
        items={p.alumni.map((a) => ({ name: a.startup.name, href: `/s/${a.startup.slug}`, hue: a.startup.hue, logo: a.startup.logo, sub: a.startup.oneLiner, end: <Row gap={1}><Pill tone="info">{a.batch || a.year}</Pill><StageBadge stage={a.startup.stage} /></Row> }))}
      />
    </Card>
  );

  const hasOverview = p.description.length > 0 || p.programs.length > 0 || p.deals.length >= 6 || p.coinvestors.length > 0 || p.media.length > 0;

  return (
    <Page>
      <Crumbs items={[{ label: "Investors", href: "/investors" }, { label: i.name }]} />
      <PageHead
        lead={<Logo name={i.name} hue={i.hue} size="lg" src={i.logo} />}
        title={i.name}
        sub={p.oneLiner || [INVESTOR_LABEL[p.type], p.hq, p.founded && `Founded ${p.founded}`].filter(Boolean).join(" · ")}
        end={<Row gap={2} wrap><SaveButton kind="investor" id={i.slug} snap={{ name: i.name }} />{host && <Button href={p.links.website} icon={ExternalLink}>{host}</Button>}<Button href={investorEditUrl(p)} icon={Pencil}>Suggest an edit</Button></Row>}
      />
      <ExternalLinks label="Links" links={[{ label: "X", href: p.links.x }, { label: "LinkedIn", href: p.links.linkedin }, { label: "YouTube", href: p.links.youtube }]} />

      <Split asideFirst>
        <Tabs label={`${i.name} view`} tabs={[{ label: "Overview", content: hasOverview && overview }, { label: "Portfolio", content: portfolio }, { label: "Alumni", content: alumni }]} />

        <Stack gap={4}>
          {investFacts.length > 0 && (
            <Card size="sm">
              <CardHead title="How they invest" end={p.pitch?.url ? <Button href={p.pitch.url} size="sm" variant="primary" iconEnd={ExternalLink}>Pitch</Button> : undefined} />
              <Facts items={investFacts} />
            </Card>
          )}

          {p.team.length > 0 && (
            <Card size="sm">
              <CardHead title="Team" sub="Who to pitch" />
              <EntityList items={p.team.map((m) => ({ name: m.person.name, href: m.person.href, hue: m.person.hue, sub: m.role, face: true, end: m.focus ? <Pill>{m.focus}</Pill> : undefined }))} />
            </Card>
          )}

          {p.funds.length > 0 && (
            <Card size="sm">
              <CardHead title="Funds" sub={p.aum !== null ? `AUM ${money(p.aum)}` : undefined} />
              <Facts items={p.funds.map((f) => ({ label: [f.name, f.vintage].filter(Boolean).join(" · "), value: f.size !== null ? money(f.size) : "—" }))} />
            </Card>
          )}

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

          {p.categoryMix.length > 0 && (
            <Card size="sm">
              <CardHead title="Deal mix" sub="From tracked deals" />
              <ShareBars data={p.categoryMix.map((c, n) => ({ label: c.category.name, value: c.count, accent: n === 0 }))} />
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
                ...(p.offices.length ? [{ label: "Offices", value: p.offices.join(", ") }] : []),
                ...(p.founded ? [{ label: "Founded", value: p.founded }] : []),
                ...(p.aum !== null ? [{ label: "AUM", value: money(p.aum) }] : []),
                ...(first ? [{ label: "First tracked round", value: month(first) }] : []),
              ]}
            />
          </Card>

          <HistoryCard file={file} />
          <Card size="sm">
            <CardHead title="Sources" sub={`${p.sources.length}`} />
            <SourceList items={p.sources.map((x) => ({ title: x.title, url: x.url, meta: [x.publisher, `retrieved ${day(x.retrieved)}`].filter(Boolean).join(" · ") }))} />
            <Row gap={2} wrap>
              <Button href={editUrl(file)} size="sm" icon={FileCode}>Edit the file</Button>
              <Button href={issueUrl("correction.yml", { title: `Correction: ${i.name}`, page: `/investors/${i.slug}` })} size="sm" variant="ghost" icon={Flag}>Report an issue</Button>
            </Row>
          </Card>
        </Stack>
      </Split>
    </Page>
  );
}
