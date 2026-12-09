import { Suspense } from "react";
import { exitLabel } from "@/data/status";
import { Briefcase, ExternalLink, Flag, Globe, Pencil } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { editUrl } from "@/config";
import { HistoryCard } from "../../_edit/history";
import { startupEditUrl } from "../../_edit/forms";
import { RelatedCard, SourcesCard } from "../../_edit/cards";
import { dossierNumbers, kindLabel, plural, roleWithFounder, roundName, sentence, valuationLabel } from "../../_edit/format";
import { getStartup, getStartups, needsInfo, related, type Startup } from "@/data";
import { displayHq } from "@/data/places";
import { tagLabel } from "@/data/tags";
import { roleFacets, roleRows } from "@/data/rows";
import { shotOf } from "@/data/shots";
import { hostOf } from "@/data/url";
import { ArticleList, day, EntityList, FundingTimeline, HeadcountView, InvestorLegend, MissingInfo, money, month, SourceList } from "@/design/ui-blocks";
import { RoleTracker } from "@/design/role-tracker";
import { SaveButton } from "@/design/saved";
import { Figure } from "@/design/ui-data";
import { Card, CardHead, Crumbs, ExternalLinks, Facts, InkPanel, List, ListRow, PageHead, PageLoading, SiteShot, type FootStat } from "@/design/ui-page";
import { Button, EmptyState, GitHubMark, Identity, InstagramMark, LinkedInMark, Logo, Page, Pill, PillLink, ProfileLinks, Prose, Row, Split, NeedsInfo, Stack, StageBadge, Text, XMark, YouTubeMark } from "@/design/ui";

type Query = PageProps<"/s/[startup]">["searchParams"];

/** Tracked dossiers are prerendered; discovered ones (thousands, light) render on demand from the same data. */
export async function generateStaticParams() {
  return (await getStartups()).filter((s) => s.tier === "tracked").map((s) => ({ startup: s.slug }));
}

export async function generateMetadata({ params }: PageProps<"/s/[startup]">): Promise<Metadata> {
  const s = await getStartup((await params).startup);
  if (!s) return { title: "Not found" };
  const f = dossierNumbers(s)?.figure;
  const lead = !f || f.label.startsWith("Last round") ? null : f.label === "Raised" ? `${f.value} raised` : `Valued at ${f.value}${f.label.startsWith("Pre-money") ? " pre-money" : ""}`;
  const facts = [lead, s.rounds.length > 0 && `${s.rounds.length} funding ${plural(s.rounds.length, "round")}`, s.roles.length > 0 && `${s.roles.length.toLocaleString("en-US")} open ${plural(s.roles.length, "role")}`].filter(Boolean).join(", ");
  return { title: s.name, description: `${sentence(s.oneLiner) || `${s.name}, a ${s.category.name} startup.`}${facts ? ` ${facts}.` : ""} Funding, investors and people, every fact sourced.` };
}

/** The homepage capture, if collect:shots stored one. */
function Shot({ slug, website }: { slug: string; website: string }) {
  const shot = shotOf(slug);
  return shot ? <SiteShot src={shot.src} href={website} host={hostOf(website)} captured={month(shot.retrieved)} /> : null;
}

/** Roles the dossier embeds: two pages; a search, filter or later page loads the rest from /rows/roles/<slug>. */
function rolesFirst(s: Startup) {
  const rows = roleRows(s);
  return rows.length > ROLES_FIRST ? { roles: rows.slice(0, ROLES_FIRST), total: rows.length, facets: roleFacets(rows), src: `/rows/roles/${s.slug}` } : { roles: rows };
}
const ROLES_FIRST = 12;
/** Investors listed before "Show all". */
const INVESTORS_SHOWN = 8;
/** Priced equity rounds: the stage pill names the latest one ("Series H"); debt, grants and the like don't move it. */
const EQUITY = /^(Pre-seed|Seed|Series [A-Z]|Growth)$/;

/** News and press in one list, newest first. */
const articles = (s: Startup) =>
  [...new Map([...s.news, ...s.media].map((a) => [a.url, a])).values()].sort((a, b) => b.date.localeCompare(a.date)).map((a) => ({ ...a, date: day(a.date) }));

/** The URL is read inside Suspense, so the shared App Shell stays URL-independent (Partial Prefetching). */
export default function Dossier({ params, searchParams }: PageProps<"/s/[startup]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <DossierContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function DossierContent({ params, searchParams }: { params: PageProps<"/s/[startup]">["params"]; searchParams: Query }) {
  const s = await getStartup((await params).startup);
  if (!s) notFound();
  if (s.tier === "discovered") return <Discovered s={s} />;
  const latest = s.rounds[0];
  const equity = s.rounds.find((r) => EQUITY.test(r.round));
  const numbers = dossierNumbers(s);
  const news = articles(s);
  const teams = Object.entries(s.roles.reduce<Record<string, number>>((a, r) => ((a[r.team || "Other"] = (a[r.team || "Other"] ?? 0) + 1), a), {}))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label, value]) => ({ label, value }));
  const nearby = await related(s, 5);
  const file = `data/startups/${s.slug}.yaml`;

  return (
    <Page>
      <Crumbs items={[{ label: "Categories", href: "/#categories" }, { label: s.category.name, href: `/c/${s.category.slug}` }, { label: s.name }]} />
      <PageHead lead={<Logo name={s.name} hue={s.hue} size="lg" src={s.logo} />} title={s.name} sub={s.oneLiner} end={<Row gap={2} wrap><SaveButton kind="startup" id={s.slug} snap={{ name: s.name }} /><Button href={startupEditUrl(s)} icon={Pencil}>Suggest an edit</Button></Row>} />
      <Row gap={2} wrap>
        {s.status !== "active" ? <ExitPill s={s} /> : equity ? <StageBadge stage={equity.round} /> : s.stage !== "Undisclosed" && <StageBadge stage={s.stage} />}
        <NeedsInfo show={needsInfo(s)} />
        <PillLink href={`/c/${s.category.slug}`} tone="ink">{s.category.name}</PillLink>
        {s.programs.map((p) => (
          <PillLink key={p.investor.slug} href={p.investor.href} tone="info">{`${p.investor.name}${p.batch ? ` ${p.batch}` : ""}`}</PillLink>
        ))}
        {s.tags.map((t) => (
          <Pill key={t} tone="outline">{tagLabel(t)}</Pill>
        ))}
      </Row>
      <ExternalLinks
        label="Links"
        tiles
        links={[
          { label: hostOf(s.links.website) || "Website", href: s.links.website, icon: Globe },
          { label: "Careers", href: s.links.careers, icon: Briefcase },
          { label: "X", href: s.links.x, icon: XMark },
          { label: "LinkedIn", href: s.links.linkedin, icon: LinkedInMark },
          { label: "GitHub", href: s.links.github, icon: GitHubMark },
          { label: "Instagram", href: s.links.instagram, icon: InstagramMark },
          { label: "YouTube", href: s.links.youtube, icon: YouTubeMark },
          ...s.links.other.map((u) => ({ label: hostOf(u) || u, href: u })),
        ]}
      />

      <Split
        lead={
          numbers && (
            <InkPanel foot={numbers.foot.length === 3 ? (numbers.foot as [FootStat, FootStat, FootStat]) : undefined}>
              <Figure value={numbers.figure.value} size={numbers.figure.value.startsWith("$") ? "display" : "num"} label={numbers.figure.label} onInk />
            </InkPanel>
          )
        }
      >
        <Stack gap={4}>
          <Shot slug={s.slug} website={s.links.website} />
          <Card>
            <CardHead title="About" />
            <Prose paragraphs={s.description} />
          </Card>

          <Card>
            <CardHead title="Funding" sub={`${s.raised !== null ? `${money(s.raised)} raised · ` : ""}${s.rounds.length} ${s.rounds.length === 1 ? "round" : "rounds"} recorded`} end={<InvestorLegend />} />
            {s.rounds.length ? (
              <FundingTimeline
                rounds={[...s.rounds].reverse().map((r) => ({
                  id: r.id,
                  round: r.round,
                  date: day(r.date),
                  amount: r.amount !== null ? money(r.amount) : null,
                  valuation: valuationLabel(r.valuation, r.basis),
                  participants: r.participants.map((p) => ({ name: p.investor.name, href: p.investor.href, kind: p.investor.type, lead: p.lead })),
                  source: { label: r.source.publisher || hostOf(r.source.url) || "Source", href: r.source.url },
                }))}
              />
            ) : (
              <EmptyState icon={Flag} title="No rounds recorded" action={<Button href={editUrl(file)} size="sm" icon={Pencil}>Add a round</Button>} />
            )}
          </Card>

          <Card>
            <CardHead title="Open roles" sub={s.roles.length ? `${s.roles.length.toLocaleString("en-US")} open${s.closedRoles ? ` · ${s.closedRoles.toLocaleString("en-US")} since filled or closed` : ""}` : undefined} end={s.links.careers ? <Button href={s.links.careers} size="sm" iconEnd={ExternalLink}>Careers</Button> : undefined} />
            {s.roles.length ? (
              <RoleTracker {...rolesFirst(s)} teams={teams} company={s.name} />
            ) : (
              <EmptyState icon={Briefcase} title="No open roles found" />
            )}
          </Card>

          {news.length > 0 && (
            <Card>
              <CardHead title="In the news" sub={`${news.length} ${plural(news.length, "article")}`} />
              <ArticleList showType items={news} />
            </Card>
          )}
        </Stack>

        <Stack gap={4}>
          {s.people.length > 0 && (
            <Card size="sm">
              <CardHead title="People" />
              <List>
                {s.people.map((p) => (
                  <ListRow key={p.slug} tight end={<ProfileLinks name={p.name} x={p.x} linkedin={p.linkedin} />}>
                    <Identity name={p.name} href={`/people/${p.slug}`} sub={roleWithFounder(p.role, p.founder)} face hue={p.hue} />
                  </ListRow>
                ))}
              </List>
            </Card>
          )}

          {s.headcount.length > 0 && (
            <Card size="sm">
              <CardHead title="Headcount" />
              <HeadcountView points={s.headcount.map((h) => ({ label: month(h.date), count: h.count, source: h.source.publisher || "source" }))} />
            </Card>
          )}

          <Card size="sm">
            <Facts
              items={[
                ...(s.founded ? [{ label: "Founded", value: s.founded }] : []),
                ...(s.hq ? [{ label: "HQ", value: displayHq(s.hq) }] : []),
                ...(latest ? [{ label: "Last round", value: [roundName(latest.round), latest.amount !== null && money(latest.amount), month(latest.date)].filter(Boolean).join(" · ") }] : []),
                { label: "Last verified", value: day(s.lastVerified) },
              ]}
            />
          </Card>

          {s.investors.length > 0 && (
            <Card size="sm">
              <CardHead title="Investors" sub={`${s.investors.length} ${plural(s.investors.length, "investor")}`} />
              {s.investors.length > INVESTORS_SHOWN ? (
                <Suspense fallback={<Investors s={s} all={false} />}>
                  <InvestorsFromUrl s={s} searchParams={searchParams} />
                </Suspense>
              ) : (
                <Investors s={s} all />
              )}
            </Card>
          )}

          <RelatedCard items={nearby} />

          <HistoryCard file={file} />
          <SourcesCard file={file} sources={s.sources} title={s.name} page={`/s/${s.slug}`} />
          <MissingInfo missing={s.missing} href={startupEditUrl(s)} />
        </Stack>
      </Split>
    </Page>
  );
}

/** A discovered startup: only what the discovery pass sourced. No empty sections. */
async function Discovered({ s }: { s: NonNullable<Awaited<ReturnType<typeof getStartup>>> }) {
  const file = `data/startups/${s.slug}.yaml`;
  const nearby = await related(s, 5);
  return (
    <Page>
      <Crumbs items={[{ label: "Categories", href: "/#categories" }, { label: s.category.name, href: `/c/${s.category.slug}` }, { label: s.name }]} />
      <PageHead lead={<Logo name={s.name} hue={s.hue} size="lg" src={s.logo} />} title={s.name} sub={s.oneLiner} end={<Row gap={2} wrap><SaveButton kind="startup" id={s.slug} snap={{ name: s.name }} /><Button href={s.links.website} icon={ExternalLink}>{hostOf(s.links.website) || "Website"}</Button><Button href={startupEditUrl(s)} icon={Pencil}>Suggest an edit</Button></Row>} />
      <Row gap={2} wrap>
        {s.status !== "active" && <ExitPill s={s} />}
        <NeedsInfo show={needsInfo(s)} />
        <PillLink href={`/c/${s.category.slug}`} tone="ink">{s.category.name}</PillLink>
        {s.founded && <Pill tone="outline">{`Founded ${s.founded}`}</Pill>}
        {s.tags.map((t) => (
          <Pill key={t} tone="outline">{tagLabel(t)}</Pill>
        ))}
      </Row>
      <Split>
        <Stack gap={4}>
          <Shot slug={s.slug} website={s.links.website} />
          <Card size="sm">
            <CardHead title="Found via" sub={`${s.foundVia.length} ${plural(s.foundVia.length, "source")}`} />
            <SourceList items={s.foundVia.map((v) => ({ title: v.label, url: v.url, meta: `retrieved ${day(v.retrieved)}` }))} />
          </Card>
          <SourcesCard file={file} sources={s.sources} title={s.name} page={`/s/${s.slug}`} />
        </Stack>
        <Stack gap={4}>
          <MissingInfo missing={s.missing} href={startupEditUrl(s)} />
          <RelatedCard items={nearby} />
          <HistoryCard file={file} />
        </Stack>
      </Split>
    </Page>
  );
}

/** The investor list: leads first, the first few unless `all` (`?investors=all`, read by InvestorsFromUrl). Unknown kinds say nothing rather than "Other". */
function Investors({ s, all }: { s: Startup; all: boolean }) {
  return (
    <EntityList
      limit={all ? undefined : INVESTORS_SHOWN}
      more={all ? undefined : `/s/${s.slug}?investors=all`}
      items={s.investors.map(({ investor: i, rounds, led }) => ({
        key: i.slug,
        name: i.name,
        href: i.href,
        hue: i.hue,
        logo: i.logo,
        face: i.type === "person",
        sub: led.length ? `Led ${led.join(", ")}` : kindLabel(i.type) || undefined,
        end: <Text size="micro" tone="muted">{rounds ? `${rounds} ${plural(rounds, "round")}` : "Program"}</Text>,
      }))}
    />
  );
}
async function InvestorsFromUrl({ s, searchParams }: { s: Startup; searchParams: Query }) {
  return <Investors s={s} all={(await searchParams).investors === "all"} />;
}

/** Acquired / public / shut down, with the month when sourced (e.g. "Acquired · Oct 2024"). */
function ExitPill({ s }: { s: NonNullable<Awaited<ReturnType<typeof getStartup>>> }) {
  const label = exitLabel(s);
  if (!label) return null;
  return <Pill tone="black">{s.exit?.date ? `${label} · ${exitMonth(s.exit.date)}` : label}</Pill>;
}
const exitMonth = (d: string) => (/^\d{4}-\d{2}/.test(d) ? new Date(`${d.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) : d.slice(0, 4));
