import { Suspense, type ReactNode } from "react";
import { ExternalLink, Inbox, Pencil } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HistoryCard } from "../../_edit/history";
import { investorEditUrl } from "../../_edit/forms";
import { coinvestorItems, SourcesCard } from "../../_edit/cards";
import { checkRange, dealRows, kindLabel, plural, sentence } from "../../_edit/format";
import { displayHq } from "@/data/places";
import { getInvestor, getInvestors, type InvestorProfile } from "@/data";
import { exitLabel } from "@/data/status";
import { hostOf } from "@/data/url";
import { SaveButton } from "@/design/saved";
import { PortfolioTable } from "@/design/tracker-table";
import { ArticleList, day, EntityList, money, month } from "@/design/ui-blocks";
import { Barcode, ShareBars } from "@/design/ui-data";
import { DEAL_SORT, orderRows, parseSort } from "@/design/order";
import { Card, CardHead, Crumbs, ExternalLinks, Facts, List, ListRow, LoadMore, PageHead, PageLoading, TabLinks } from "@/design/ui-page";
import { Button, EmptyState, Logo, Page, Pill, Prose, Row, Skeleton, Split, Stack, StageBadge, Text } from "@/design/ui";

/** The 1,500 most active firms are built ahead; the rest render on first visit and are then cached. */
export async function generateStaticParams() {
  const profiles = (await Promise.all((await getInvestors()).map((i) => getInvestor(i.slug)))).filter((p) => p !== undefined);
  return profiles.sort((a, b) => b.deals.length + b.alumni.length - (a.deals.length + a.alumni.length)).slice(0, 1500).map((p) => ({ investor: p.investor.slug }));
}

export async function generateMetadata({ params }: PageProps<"/investors/[investor]">): Promise<Metadata> {
  const p = await getInvestor((await params).investor);
  if (!p) return { title: "Not found" };
  const backed = new Set(p.deals.map((d) => d.startup.slug)).size;
  const leads = p.deals.filter((d) => d.lead).length;
  const top = [...p.categoryMix].sort((a, b) => b.count - a.count).slice(0, 3).map((c) => c.category.name);
  const kind = kindLabel(p.type);
  const who = sentence(p.oneLiner) || `${p.investor.name}${kind ? `, ${kind.toLowerCase()}` : ""}${p.hq ? ` in ${displayHq(p.hq)}` : ""}.`;
  const record = backed ? ` ${backed.toLocaleString("en-US")} ${plural(backed, "startup")} backed${leads ? `, ${leads.toLocaleString("en-US")} ${plural(leads, "round")} led` : ""}${top.length ? `; most in ${top.join(", ")}` : ""}.` : "";
  return { title: p.investor.name, description: `${who}${record} Portfolio, co-investors and exits, every deal sourced.` };
}

/** Deals per quarter from the first deal on record to the last: the barcode motif. */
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
export default function InvestorPage({ params, searchParams }: PageProps<"/investors/[investor]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <InvestorPageContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

type Query = PageProps<"/investors/[investor]">["searchParams"];
type Tab = { key: "overview" | "portfolio" | "alumni"; label: string };

/** Portfolio rows and alumni per Load more. */
const STEP = 25;
/** Exits shown before "Show all". */
const EXITS_SHOWN = 8;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
/** `?show=` as a whole number of steps, at least one. */
const shownOf = (v: string | string[] | undefined) => Math.max(STEP, Math.ceil((Number(one(v)) || 0) / STEP) * STEP);
const query = (o: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

const LEAD_LABEL: Record<string, string> = { leads: "Usually leads", "co-leads": "Co-leads", follows: "Follows on", "leads-or-follows": "Leads or follows" };

async function InvestorPageContent({ params, searchParams }: { params: PageProps<"/investors/[investor]">["params"]; searchParams: Query }) {
  const found = await getInvestor((await params).investor);
  if (!found) notFound();
  const p = found;
  const { investor: i } = p;
  const leads = p.deals.filter((d) => d.lead).length;
  const first = p.deals.length ? p.deals[p.deals.length - 1].round.date : "";
  const isProgram = PROGRAM_TYPES.has(p.type);
  const file = `data/investors/${i.slug}.yaml`;
  const host = hostOf(p.links.website);
  const t = p.thesis;
  const check = t ? checkRange(t.checkMin, t.checkMax) : "";
  const investFacts = [
    ...(check ? [{ label: "Check size", value: check }] : []),
    ...(t?.sweetSpot ? [{ label: "Sweet spot", value: t.sweetSpot }] : []),
    ...(t?.leadStyle || p.deals.length ? [{ label: "Lead or follow", value: [t?.leadStyle && LEAD_LABEL[t.leadStyle], p.deals.length && `led ${leads} of ${p.deals.length} ${plural(p.deals.length, "round")}`].filter(Boolean).join(" · ") }] : []),
    ...(t?.stages.length ? [{ label: "Stages", value: <Row gap={1} wrap>{t.stages.map((x) => <StageBadge key={x} stage={x} />)}</Row>, long: true }] : []),
    ...(t?.sectors.length ? [{ label: "Sectors", value: <Row gap={1} wrap>{t.sectors.map((x) => <Pill key={x}>{x}</Pill>)}</Row>, long: true }] : []),
    ...(t?.geography ? [{ label: "Geography", value: t.geography }] : []),
    ...(p.pitch ? [{ label: "How to pitch", value: p.pitch.how, long: true }] : []),
  ];

  const overview = (
    <Stack gap={4}>
      {p.description.length > 0 && (
        <Card>
          <CardHead title="About" sub={[kindLabel(p.type), p.hq && displayHq(p.hq), p.offices.length > 0 && `${p.offices.length + 1} offices`, p.founded && `Founded ${p.founded}`].filter(Boolean).join(" · ")} />
          <Prose paragraphs={p.description} />
        </Card>
      )}

      {p.programs.length > 0 && (
        <Card>
          <CardHead title="Programs" sub={`${p.programs.length} ${plural(p.programs.length, "program")}`} />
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
          <EntityList items={coinvestorItems(p.coinvestors.slice(0, 8), (n) => <Text size="small" tone="muted">{`${n} ${n === 1 ? "round" : "rounds"}`}</Text>)} />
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

  const hasOverview = p.description.length > 0 || p.programs.length > 0 || p.deals.length >= 6 || p.coinvestors.length > 0 || p.media.length > 0;
  const tabs: Tab[] = [
    ...(hasOverview ? [{ key: "overview" as const, label: "Overview" }] : []),
    ...(p.deals.length > 0 || !isProgram ? [{ key: "portfolio" as const, label: "Portfolio" }] : []),
    ...(isProgram ? [{ key: "alumni" as const, label: "Alumni" }] : []),
  ];

  return (
    <Page>
      <Crumbs items={[{ label: "Investors", href: "/investors" }, { label: i.name }]} />
      <PageHead
        lead={<Logo name={i.name} hue={i.hue} size="lg" src={i.logo} />}
        title={i.name}
        sub={p.oneLiner || [kindLabel(p.type), p.hq && displayHq(p.hq), p.founded && `Founded ${p.founded}`].filter(Boolean).join(" · ")}
        end={<Row gap={2} wrap><SaveButton kind="investor" id={i.slug} snap={{ name: i.name }} />{host && <Button href={p.links.website} icon={ExternalLink}>{host}</Button>}<Button href={investorEditUrl(p)} icon={Pencil}>Suggest an edit</Button></Row>}
      />
      <ExternalLinks label="Links" links={[{ label: "X", href: p.links.x }, { label: "LinkedIn", href: p.links.linkedin }, { label: "YouTube", href: p.links.youtube }]} />

      <Split>
        {tabs.length > 0 && (
          <Suspense fallback={<Skeleton width="lg" />}>
            <TabBody p={p} tabs={tabs} overview={overview} searchParams={searchParams} />
          </Suspense>
        )}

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
              <CardHead title="Deal mix" sub="By category, from recorded rounds" />
              <ShareBars data={p.categoryMix.map((c, n) => ({ label: c.category.name, value: c.count, accent: n === 0 }))} />
            </Card>
          )}

          {p.exits.length > 0 && (
            <Card size="sm">
              <CardHead title="Exits" sub={p.exits.length > EXITS_SHOWN ? `${p.exits.length} ${plural(p.exits.length, "exit")}` : undefined} />
              {p.exits.length > EXITS_SHOWN ? (
                <Suspense fallback={<Exits p={p} limit={EXITS_SHOWN} />}>
                  <ExitsFromUrl p={p} searchParams={searchParams} />
                </Suspense>
              ) : (
                <Exits p={p} />
              )}
            </Card>
          )}

          <Card size="sm">
            <Facts
              items={[
                ...(kindLabel(p.type) ? [{ label: "Type", value: kindLabel(p.type) }] : []),
                ...(p.hq ? [{ label: "HQ", value: displayHq(p.hq) }] : []),
                ...(p.offices.length ? [{ label: "Offices", value: p.offices.map(displayHq).join(" · "), long: true }] : []),
                ...(p.founded ? [{ label: "Founded", value: p.founded }] : []),
                ...(p.aum !== null ? [{ label: "AUM", value: money(p.aum) }] : []),
                ...(first ? [{ label: "First round on record", value: month(first) }] : []),
              ]}
            />
          </Card>

          <HistoryCard file={file} />
          <SourcesCard file={file} sources={p.sources} title={i.name} page={`/investors/${i.slug}`} />
        </Stack>
      </Split>
    </Page>
  );
}

/** `?exits=all` lists every exit; otherwise the first few and "Show all" (which keeps the open tab). */
async function ExitsFromUrl({ p, searchParams }: { p: InvestorProfile; searchParams: Query }) {
  const q = await searchParams;
  return q.exits === "all" ? <Exits p={p} /> : <Exits p={p} limit={EXITS_SHOWN} more={`/investors/${p.investor.slug}${query({ tab: one(q.tab), sort: one(q.sort), show: one(q.show), exits: "all" })}`} />;
}

function Exits({ p, limit, more }: { p: InvestorProfile; limit?: number; more?: string }) {
  return <EntityList limit={limit} more={more ?? `/investors/${p.investor.slug}?exits=all`} items={p.exits.map((s) => ({ name: s.name, href: `/s/${s.slug}`, hue: s.hue, logo: s.logo, end: <Pill tone="outline">{exitLabel(s)}</Pill> }))} />;
}

/**
 * The open tab (`?tab=`, the first tab by default) and only that tab: the bar is links, so switching renders the
 * next tab on the server. Portfolio is sorted on the server (`?sort=`) and both long lists grow by Load more
 * (`?show=`).
 */
async function TabBody({ p, tabs, overview, searchParams }: { p: InvestorProfile; tabs: Tab[]; overview: ReactNode; searchParams: Query }) {
  const q = await searchParams;
  const tab = tabs.find((t) => t.key === one(q.tab)) ?? tabs[0];
  const base = `/investors/${p.investor.slug}`;
  const exits = one(q.exits);
  const bar = <TabLinks label={`${p.investor.name} view`} tabs={tabs.map((t) => ({ label: t.label, href: `${base}${query({ tab: t === tabs[0] ? undefined : t.key, exits })}`, on: t === tab }))} />;
  const show = shownOf(q.show);
  let body: ReactNode = overview;

  if (tab.key === "portfolio") {
    const companies = new Set(p.deals.map((d) => d.startup.slug)).size;
    const leads = p.deals.filter((d) => d.lead).length;
    const sort = parseSort(q.sort, Object.keys(DEAL_SORT), { key: "date", dir: "desc" }) ?? { key: "date", dir: "desc" as const };
    // Newest first stays the deals' own order; any other column re-sorts every deal before the cut.
    const rows = sort.key === "date" && sort.dir === "desc" ? dealRows(p.deals.slice(0, show)) : orderRows(dealRows(p.deals), DEAL_SORT[sort.key], sort.dir).slice(0, show);
    const keep = { tab: tab === tabs[0] ? undefined : tab.key, exits };
    body = (
      <Card flush>
        <CardHead pad title="Portfolio" sub={p.deals.length ? `${companies} ${companies === 1 ? "company" : "companies"} · ${p.deals.length} ${p.deals.length === 1 ? "round" : "rounds"}${leads ? ` · led ${leads}` : ""}` : undefined} />
        {p.deals.length ? (
          <PortfolioTable
            label={`${p.investor.name} portfolio`}
            rows={rows}
            paged={{ sort, query: query({ ...keep, show: show > STEP ? show : undefined }).slice(1), more: <LoadMore table shown={rows.length} total={p.deals.length} href={`${base}${query({ ...keep, sort: `${sort.key}.${sort.dir}`, show: show + STEP })}`} /> }}
          />
        ) : (
          <EmptyState icon={Inbox} title="No rounds on record yet" />
        )}
      </Card>
    );
  } else if (tab.key === "alumni") {
    const shown = p.alumni.slice(0, show);
    body = (
      <Card>
        <CardHead title="Alumni in the tracker" sub={p.alumni.length ? `${p.alumni.length.toLocaleString("en-US")}` : undefined} />
        <EntityList
          empty="No alumni on record yet"
          items={shown.map((a) => ({ name: a.startup.name, href: `/s/${a.startup.slug}`, hue: a.startup.hue, logo: a.startup.logo, sub: a.startup.oneLiner, end: <Row gap={1}><Pill tone="info">{a.batch || a.year}</Pill><StageBadge stage={a.startup.stage} /></Row> }))}
        />
        <LoadMore shown={shown.length} total={p.alumni.length} href={`${base}${query({ tab: tab === tabs[0] ? undefined : tab.key, exits, show: show + STEP })}`} />
      </Card>
    );
  }
  return (
    <Stack gap={4}>
      {bar}
      {body}
    </Stack>
  );
}
