import { Suspense } from "react";
import { ExternalLink, FileCode, Flag, Pencil, UserX } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { editUrl, issueUrl } from "@/config";
import { HistoryCard } from "../../_edit/history";
import { personEditUrl } from "../../_edit/forms";
import { getPeople, getPerson, INVESTOR_LABEL } from "@/data";
import { PortfolioTable } from "@/design/tracker-table";
import { ArticleList, day, EntityList, ExperienceList, month, SourceList } from "@/design/ui-blocks";
import { Card, CardHead, Crumbs, ExternalLinks, Facts, PageHead, PageLoading } from "@/design/ui-page";
import { Button, Logo, Page, ProfileLinks, Row, Split, Stack, Text } from "@/design/ui";

/** The 1,500 most connected people are built ahead; everyone else renders on first visit and is then cached. */
export async function generateStaticParams() {
  const weight = (p: Awaited<ReturnType<typeof getPeople>>[number]) => p.companies.length + p.deals.length + p.affiliations.length;
  return [...(await getPeople())].sort((a, b) => weight(b) - weight(a)).slice(0, 1500).map((p) => ({ person: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/people/[person]">): Promise<Metadata> {
  const p = await getPerson((await params).person);
  return p ? { title: `${p.name} · Openround`, description: p.headline } : { title: "Not found" };
}

/** "Feb 2015 – Jan 2021"; an open end shows only the start, since "now" is not known. */
const span = (from: string, to: string) => (from && to ? `${month(from)} – ${month(to)}` : from ? `From ${month(from)}` : to ? `Until ${month(to)}` : "");

/** The URL is read inside Suspense, so the shared App Shell stays URL-independent (Partial Prefetching). */
export default function PersonPage({ params }: PageProps<"/people/[person]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <PersonPageContent params={params} />
    </Suspense>
  );
}

async function PersonPageContent({ params }: { params: PageProps<"/people/[person]">["params"] }) {
  const p = await getPerson((await params).person);
  if (!p) notFound();
  const file = `data/people/${p.slug}.yaml`;
  const site = p.links.website ? new URL(p.links.website).host.replace(/^www\./, "") : "";

  return (
    <Page>
      <Crumbs items={[{ label: "People", href: "/people" }, { label: p.name }]} />
      <PageHead
        lead={<Logo name={p.name} hue={p.hue} size="lg" face />}
        title={p.name}
        sub={[p.headline, p.location].filter(Boolean).join(" · ")}
        end={<><ProfileLinks name={p.name} x={p.links.x} linkedin={p.links.linkedin} size="md" />{site && <Button href={p.links.website} icon={ExternalLink}>{site}</Button>}<Button href={personEditUrl(p)} icon={Pencil}>Suggest an edit</Button></>}
      />
      <ExternalLinks label="Links" links={[{ label: "GitHub", href: p.links.github }, { label: "YouTube", href: p.links.youtube }]} />

      <Split asideFirst>
        <Stack gap={4}>
          {p.companies.length > 0 && (
            <Card>
              <CardHead title="Companies" />
              <ExperienceList
                items={p.companies.map((c) => ({
                  org: c.startup.name,
                  title: c.founder && !/founder/i.test(c.role) ? `${c.role} · Founder` : c.role,
                  years: span(c.from, c.to),
                  outcome: c.startup.stage === "Acquired" || c.startup.stage === "Public" ? c.startup.stage : undefined,
                  href: `/s/${c.startup.slug}`,
                }))}
              />
            </Card>
          )}

          {p.experience.length > 0 && (
            <Card>
              <CardHead title="Experience" />
              <ExperienceList items={p.experience.map((e) => ({ org: e.org, title: e.role, years: span(e.from, e.to), outcome: e.outcome }))} />
            </Card>
          )}

          {p.deals.length > 0 && (
            <Card flush>
              <CardHead pad title="Angel investments" sub={`${new Set(p.deals.map((d) => d.startup.slug)).size} tracked · ${p.deals.length} ${p.deals.length === 1 ? "round" : "rounds"}`} />
              <PortfolioTable
                label={`${p.name} investments`}
                rows={p.deals.map((d) => ({ id: d.round.id, name: d.startup.name, hue: d.startup.hue, logo: d.startup.logo, href: `/s/${d.startup.slug}`, category: d.startup.category.name, round: d.round.round, date: month(d.round.date), dateKey: d.round.date, amount: d.round.amount, lead: d.lead }))}
              />
            </Card>
          )}

          {p.media.length > 0 && (
            <Card>
              <CardHead title="Talks, podcasts and press" />
              <ArticleList showType items={p.media.map((m) => ({ headline: m.title, url: m.url, outlet: m.outlet, date: day(m.date), type: m.type }))} />
            </Card>
          )}
        </Stack>

        <Stack gap={4}>
          {(p.location || p.education.length > 0) && (
            <Card size="sm">
              <Facts
                items={[
                  ...(p.location ? [{ label: "Based in", value: p.location }] : []),
                  ...p.education.map((e) => ({ label: e.school, value: [e.degree, e.year].filter(Boolean).join(" · ") || "—", long: true })),
                ]}
              />
            </Card>
          )}

          {p.affiliations.length > 0 && (
            <Card size="sm">
              <CardHead title="Investor roles" />
              <EntityList items={p.affiliations.map((a) => ({ name: a.investor.name, href: a.investor.href, hue: a.investor.hue, logo: a.investor.logo, sub: [a.role, span(a.from, a.to)].filter(Boolean).join(" · ") }))} />
            </Card>
          )}

          {p.cofounders.length > 0 && (
            <Card size="sm">
              <CardHead title="Co-founders" />
              <EntityList items={p.cofounders.map((c) => ({ name: c.person.name, href: c.person.href, hue: c.person.hue, sub: c.startup.name, face: true }))} />
            </Card>
          )}

          {p.coinvestors.length > 0 && (
            <Card size="sm">
              <CardHead title="Invests alongside" />
              <EntityList items={p.coinvestors.slice(0, 8).map((c) => ({ name: c.investor.name, href: c.investor.href, hue: c.investor.hue, logo: c.investor.logo, face: c.investor.type === "person", sub: INVESTOR_LABEL[c.investor.type], end: <Text size="micro" tone="muted">{`${c.count}×`}</Text> }))} />
            </Card>
          )}

          <HistoryCard file={file} />
          <Card size="sm">
            <CardHead title="Sources" sub={`${p.sources.length}`} />
            <SourceList items={p.sources.map((x) => ({ title: x.title, url: x.url, meta: [x.publisher, `retrieved ${day(x.retrieved)}`].filter(Boolean).join(" · ") }))} />
            <Row gap={2} wrap>
              <Button href={editUrl(file)} size="sm" icon={FileCode}>Edit the file</Button>
              <Button href={issueUrl("correction.yml", { title: `Correction: ${p.name}`, page: `/people/${p.slug}` })} size="sm" variant="ghost" icon={Flag}>Report an issue</Button>
              <Button href={issueUrl("removal.yml", { title: `Removal request: ${p.name}`, page: `/people/${p.slug}` })} size="sm" variant="ghost" icon={UserX}>Request removal</Button>
            </Row>
          </Card>
        </Stack>
      </Split>
    </Page>
  );
}
