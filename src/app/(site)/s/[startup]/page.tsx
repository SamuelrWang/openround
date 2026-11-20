import { Suspense } from "react";
import { Briefcase, ExternalLink, FileCode, Flag, Globe, Newspaper, Pencil } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { editUrl, issueUrl } from "@/config";
import { getStartup, getStartups, INVESTOR_LABEL, related } from "@/data";
import { shotOf } from "@/data/shots";
import { ArticleList, day, FundingTimeline, HeadcountView, InvestorLegend, money, month, SourceList } from "@/design/ui-blocks";
import { RoleTracker } from "@/design/role-tracker";
import { Figure } from "@/design/ui-data";
import { Card, CardHead, Crumbs, ExternalLinks, Facts, InkPanel, List, ListRow, PageHead, PageLoading, SiteShot } from "@/design/ui-page";
import { Button, EmptyState, GitHubMark, Identity, InstagramMark, LinkedInMark, Logo, Page, Pill, PillLink, ProfileLinks, Prose, Row, Split, Stack, StageBadge, Text, TierBadge, XMark, YouTubeMark } from "@/design/ui";

/** Tracked dossiers are prerendered; discovered ones (thousands, light) render on demand from the same data. */
export async function generateStaticParams() {
  return (await getStartups()).filter((s) => s.tier === "tracked").map((s) => ({ startup: s.slug }));
}

export async function generateMetadata({ params }: PageProps<"/s/[startup]">): Promise<Metadata> {
  const s = await getStartup((await params).startup);
  return s ? { title: `${s.name} · Openround`, description: s.oneLiner } : { title: "Not found" };
}

const hostOf = (u: string) => new URL(u).host.replace(/^www\./, "");

/** The homepage capture, if collect:shots stored one. */
function Shot({ slug, website }: { slug: string; website: string }) {
  const shot = shotOf(slug);
  return shot ? <SiteShot src={shot.src} href={website} host={hostOf(website)} captured={month(shot.retrieved)} /> : null;
}

/**
 * "Suggest an edit": the edit-startup issue form with every field filled in from the page, so a contributor
 * changes values in place instead of editing YAML. Long fields are capped to keep the URL under GitHub's limit.
 */
function editFormUrl(s: NonNullable<Awaited<ReturnType<typeof getStartup>>>) {
  const l = s.links;
  const cap = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
  const rounds = s.rounds.slice(0, 15).map((r) => {
    const lead = r.participants.filter((p) => p.lead).map((p) => p.investor.name);
    const rest = r.participants.filter((p) => !p.lead).map((p) => p.investor.name);
    return [r.round, r.date, r.amount !== null ? money(r.amount) : "undisclosed", lead.length ? `lead: ${lead.join(", ")}` : "", rest.length ? `with: ${cap(rest.join(", "), 160)}` : "", valuationNote(r.valuation, r.basis) ?? ""].filter(Boolean).join(" · ");
  });
  return issueUrl("edit-startup.yml", {
    title: `Edit: ${s.name}`,
    page: `/s/${s.slug}`,
    name: s.name,
    one_liner: s.oneLiner,
    website: l.website,
    links: [l.careers, l.x, l.linkedin, l.github, l.instagram, l.youtube, ...l.other].filter(Boolean).join("\n"),
    category: s.category.name,
    tags: s.tags.join(", "),
    founded: s.founded,
    hq: s.hq,
    about: cap(s.description.join("\n\n"), 1200),
    people: s.people.map((p) => [p.name, p.role, p.linkedin || p.x].filter(Boolean).join(", ")).join("\n"),
    rounds: rounds.join("\n"),
  });
}

const valuationNote = (v: number | null, basis: string) => (v === null ? null : `${money(v)} ${basis === "pre" ? "pre-money" : "post-money"}`);

/** The URL is read inside Suspense, so the shared App Shell stays URL-independent (Partial Prefetching). */
export default function Dossier({ params }: PageProps<"/s/[startup]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <DossierContent params={params} />
    </Suspense>
  );
}

async function DossierContent({ params }: { params: PageProps<"/s/[startup]">["params"] }) {
  const s = await getStartup((await params).startup);
  if (!s) notFound();
  if (s.tier === "discovered") return <Discovered s={s} />;
  const latest = s.rounds[0];
  const priced = s.rounds.find((r) => r.valuation !== null);
  const teams = Object.entries(s.roles.reduce<Record<string, number>>((a, r) => ((a[r.team || "Other"] = (a[r.team || "Other"] ?? 0) + 1), a), {}))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label, value]) => ({ label: label.replace(/ Department$/, ""), value }));
  const nearby = await related(s, 5);
  const file = `data/startups/${s.slug}.yaml`;

  return (
    <Page>
      <Crumbs items={[{ label: "Categories", href: "/#categories" }, { label: s.category.name, href: `/c/${s.category.slug}` }, { label: s.name }]} />
      <PageHead lead={<Logo name={s.name} hue={s.hue} size="lg" src={s.logo} />} title={s.name} sub={s.oneLiner} end={<Button href={editFormUrl(s)} icon={Pencil}>Suggest an edit</Button>} />
      <Row gap={2} wrap>
        <StageBadge stage={s.stage} />
        <PillLink href={`/c/${s.category.slug}`} tone="ink">{s.category.name}</PillLink>
        {s.programs.map((p) => (
          <PillLink key={p.investor.slug} href={p.investor.href} tone="info">{`${p.investor.name}${p.batch ? ` ${p.batch}` : ""}`}</PillLink>
        ))}
        {s.tags.map((t) => (
          <Pill key={t} tone="outline">{t}</Pill>
        ))}
      </Row>
      <ExternalLinks
        label="Links"
        tiles
        links={[
          { label: hostOf(s.links.website), href: s.links.website, icon: Globe },
          { label: "Careers", href: s.links.careers, icon: Briefcase },
          { label: "X", href: s.links.x, icon: XMark },
          { label: "LinkedIn", href: s.links.linkedin, icon: LinkedInMark },
          { label: "GitHub", href: s.links.github, icon: GitHubMark },
          { label: "Instagram", href: s.links.instagram, icon: InstagramMark },
          { label: "YouTube", href: s.links.youtube, icon: YouTubeMark },
          ...s.links.other.map((u) => ({ label: hostOf(u), href: u })),
        ]}
      />

      <Split asideFirst>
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
                  valuation: valuationNote(r.valuation, r.basis),
                  participants: r.participants.map((p) => ({ name: p.investor.name, href: p.investor.href, kind: p.investor.type, lead: p.lead })),
                  source: { label: r.source.publisher || new URL(r.source.url).host, href: r.source.url },
                }))}
              />
            ) : (
              <EmptyState icon={Flag} title="No rounds recorded" action={<Button href={editUrl(file)} size="sm" icon={Pencil}>Add a round</Button>} />
            )}
          </Card>

          <Card>
            <CardHead title="Open roles" sub={s.roles.length ? `${s.roles.length} open${s.closedRoles ? ` · ${s.closedRoles} closed since tracking began` : ""}` : undefined} end={s.links.careers ? <Button href={s.links.careers} size="sm" iconEnd={ExternalLink}>Careers</Button> : undefined} />
            {s.roles.length ? (
              <RoleTracker roles={s.roles.map((r) => ({ title: r.title, team: r.team.replace(/ Department$/, ""), location: r.location, remote: r.remote, url: r.url, seen: month(r.firstSeen), category: r.category, locations: r.locations }))} teams={teams} />
            ) : (
              <EmptyState icon={Briefcase} title="No open roles tracked" />
            )}
          </Card>

          <Card>
            <CardHead title="News" sub={s.news.length ? `${s.news.length} articles` : undefined} />
            {s.news.length ? <ArticleList items={s.news.map((a) => ({ ...a, date: day(a.date) }))} /> : <EmptyState icon={Newspaper} title="No recent coverage" />}
          </Card>

          {s.media.length > 0 && (
            <Card>
              <CardHead title="Press and media" />
              <ArticleList showType items={s.media.map((a) => ({ ...a, date: day(a.date) }))} />
            </Card>
          )}
        </Stack>

        <Stack gap={4}>
          <InkPanel foot={[{ value: s.raised !== null ? money(s.raised) : "—", label: "Raised" }, { value: String(s.rounds.length), label: "Rounds" }, { value: String(s.roles.length), label: "Open roles" }]}>
            <Figure value={s.valuation !== null ? money(s.valuation) : "Undisclosed"} size={s.valuation !== null ? "display" : "num"} label={priced ? `Valuation · ${priced.round}, ${month(priced.date)}` : "Valuation"} onInk />
          </InkPanel>

          {s.people.length > 0 && (
            <Card size="sm">
              <CardHead title="People" />
              <List>
                {s.people.map((p) => (
                  <ListRow key={p.slug} tight end={<ProfileLinks name={p.name} x={p.x} linkedin={p.linkedin} />}>
                    <Identity name={p.name} href={`/people/${p.slug}`} sub={p.founder && !/founder/i.test(p.role) ? `${p.role} · Founder` : p.role} face hue={p.hue} />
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
                ...(s.hq ? [{ label: "HQ", value: s.hq }] : []),
                ...(latest ? [{ label: "Last round", value: `${latest.amount !== null ? `${money(latest.amount)} · ` : ""}${month(latest.date)}` }] : []),
                { label: "Last verified", value: day(s.lastVerified) },
              ]}
            />
          </Card>

          {s.investors.length > 0 && (
            <Card size="sm">
              <CardHead title="Investors" sub={`${s.investors.length}`} />
              <List>
                {s.investors.map(({ investor: i, rounds, led }) => (
                  <ListRow key={i.slug} tight href={i.href} end={<Text size="micro" tone="muted">{rounds ? `${rounds} ${rounds === 1 ? "round" : "rounds"}` : "Program"}</Text>}>
                    <Identity name={i.name} hue={i.hue} logo={i.logo} face={i.type === "person"} size="sm" sub={led.length ? `Led ${led.join(", ")}` : INVESTOR_LABEL[i.type]} />
                  </ListRow>
                ))}
              </List>
            </Card>
          )}

          {nearby.length > 0 && (
            <Card size="sm">
              <CardHead title="Related" />
              <List>
                {nearby.map((r) => (
                  <ListRow key={r.slug} tight href={`/s/${r.slug}`} end={r.tier === "tracked" ? <StageBadge stage={r.stage} /> : <TierBadge tier={r.tier} />}>
                    <Identity name={r.name} hue={r.hue} logo={r.logo} sub={r.oneLiner} size="sm" />
                  </ListRow>
                ))}
              </List>
            </Card>
          )}

          <Card size="sm">
            <CardHead title="Sources" sub={`${s.sources.length}`} />
            <SourceList items={s.sources.map((x) => ({ title: x.title, url: x.url, meta: [x.publisher, x.published ? day(x.published) : null, `retrieved ${day(x.retrieved)}`].filter(Boolean).join(" · ") }))} />
            <Row gap={2} wrap>
              <Button href={editUrl(file)} size="sm" icon={FileCode}>Edit the file</Button>
              <Button href={issueUrl("correction.yml", { title: `Correction: ${s.name}`, page: `/s/${s.slug}` })} size="sm" variant="ghost" icon={Flag}>Report an issue</Button>
            </Row>
          </Card>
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
      <PageHead lead={<Logo name={s.name} hue={s.hue} size="lg" src={s.logo} />} title={s.name} sub={s.oneLiner} end={<Row gap={2} wrap><Button href={s.links.website} icon={ExternalLink}>{hostOf(s.links.website)}</Button><Button href={editFormUrl(s)} icon={Pencil}>Suggest an edit</Button></Row>} />
      <Row gap={2} wrap>
        <TierBadge tier={s.tier} />
        <PillLink href={`/c/${s.category.slug}`} tone="ink">{s.category.name}</PillLink>
        {s.founded && <Pill tone="outline">{`Founded ${s.founded}`}</Pill>}
        {s.tags.map((t) => (
          <Pill key={t} tone="outline">{t}</Pill>
        ))}
      </Row>
      <Split asideFirst>
        <Stack gap={4}>
          <Shot slug={s.slug} website={s.links.website} />
          <Card>
            <CardHead title="Found via" sub={`${s.foundVia.length}`} />
            <SourceList items={s.foundVia.map((v) => ({ title: v.label, url: v.url, meta: `retrieved ${day(v.retrieved)}` }))} />
          </Card>
        </Stack>
        <Stack gap={4}>
          <Card size="sm">
            <CardHead title="Sources" sub={`${s.sources.length}`} />
            <SourceList items={s.sources.map((x) => ({ title: x.title, url: x.url, meta: [x.publisher, `retrieved ${day(x.retrieved)}`].filter(Boolean).join(" · ") }))} />
            <Row gap={2} wrap>
              <Button href={editUrl(file)} size="sm" icon={FileCode}>Edit the file</Button>
              <Button href={issueUrl("correction.yml", { title: `Correction: ${s.name}`, page: `/s/${s.slug}` })} size="sm" variant="ghost" icon={Flag}>Report an issue</Button>
            </Row>
          </Card>
          {nearby.length > 0 && (
            <Card size="sm">
              <CardHead title="Related" />
              <List>
                {nearby.map((r) => (
                  <ListRow key={r.slug} tight href={`/s/${r.slug}`} end={r.tier === "tracked" ? <StageBadge stage={r.stage} /> : <TierBadge tier={r.tier} />}>
                    <Identity name={r.name} hue={r.hue} logo={r.logo} sub={r.oneLiner} size="sm" />
                  </ListRow>
                ))}
              </List>
            </Card>
          )}
        </Stack>
      </Split>
    </Page>
  );
}
