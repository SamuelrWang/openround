import { Briefcase, ExternalLink, Globe, Inbox } from "lucide-react";
import { CancelControl, PaymentForm } from "@/design/billing";
import { byRank, getCategories, getInvestor, getInvestorProfiles, getPeople, latestRounds, getPerson, getStartup, getStartups, startupsIn, summarize } from "@/data";
import { SearchBox } from "@/design/search";
import { ConnectCard, CopyCode } from "@/design/connect";
import { AccountKey } from "@/design/account-key";
import { mcpSnippets } from "@/mcp/snippets";
import { Suspense } from "react";
import { CategoryExplorer, PortfolioTable, StartupTable } from "@/design/tracker-table";
import { ActiveStrip, InvestorExplorer, PeopleExplorer, PersonTile } from "@/design/directory";
import { firmRows, personRows } from "@/data/directory";
import { REGION_OPTIONS } from "@/data/regions";
import { categoryCounts, categoryRows, FIRST_ROWS, roleFacets, roleRows, sectorCounts } from "@/data/rows";
import { ArticleList, CategoryCard, ChangeLog, day, EntityList, ExperienceList, FundingTimeline, HeadcountView, InvestorLegend, MissingInfo, money, month, RoundRow, RoundTile, SourceList } from "@/design/ui-blocks";
import { RoleItem, RoleTracker } from "@/design/role-tracker";
import { SaveToggle } from "@/design/interactive";
import { SavedLists } from "@/design/saved-lists";
import { DotBurst } from "@/design/ui-data";
import { Card, CardHead, ChipLinks, Crumbs, ExternalLinks, Facts, Hero, List, LoadMore, PageHead, SiteShot, TabLinks } from "@/design/ui-page";
import { dealRows } from "../(site)/_edit/format";
import { shotOf } from "@/data/shots";
import { historyOf } from "@/data/history";
import { Button, EmptyState, GitHubMark, Grid, InstagramMark, LinkedInMark, Logo, Pill, Prose, Row, NeedsInfo, Stack, StageBadge, Text, XMark, YouTubeMark } from "@/design/ui";
import { Group, Specimen } from "./specimen";

const hostOfSite = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** Curated specimens first (Modal, Accel, Brett Adcock, Anduril); when one leaves the data, the richest entity of its kind stands in. */
export async function Tracker() {
  const [categories, all, modal, accelProfile, brettProfile, wide, profiles, people] = await Promise.all([getCategories(), getStartups(), getStartup("modal"), getInvestor("accel"), getPerson("brett-adcock"), getStartup("anduril"), getInvestorProfiles(), getPeople()]);
  const tracked = categories.map((c) => summarize(c, all)).filter((c) => c.count > 0);
  const ranked = all.filter((x) => x.tier === "tracked").sort(byRank);
  const s = modal ?? ranked.find((x) => x.rounds.length && x.roles.length) ?? ranked[0] ?? all[0];
  const accel = accelProfile ?? profiles.reduce<(typeof profiles)[number] | undefined>((best, p) => (!best || p.deals.length > best.deals.length ? p : best), undefined);
  const brett = brettProfile ?? people.find((p) => p.experience.length);
  const config = mcpSnippets().find((x) => x.label === "Cursor");
  if (!s)
    return (
      <Group id="tracker" index="09" title="Tracker pages">
        <Text size="small" tone="muted">No startups in data/ yet</Text>
      </Group>
    );
  const shot = shotOf(s.slug);
  const host = hostOfSite(s.links.website);
  const rows = (await startupsIn(s.category.slug)).active;
  const [firms, persons] = await Promise.all([firmRows(), personRows()]);
  const neuro = await categoryRows("neurotech");
  return (
    <Group id="tracker" index="09" title="Tracker pages">
      <Specimen name="Hero · SearchBox lg · DotBurst · ConnectCard black in the hero">
        <Hero
          eyebrow={<Pill tone="accent" size="md">Openround</Pill>}
          title="Every startup, round and open role, sourced."
          search={<SearchBox size="lg" placeholder="Search startups, investors, founders" />}
          chips={<ConnectCard tone="black" title="Search from your agent" badge={<Pill tone="accent">MCP</Pill>} snippets={mcpSnippets()} />}
          art={<DotBurst values={[2, 1, 3, 1, 2, 4, 1, 2, 5, 3, 1, 2, 3, 6, 2, 1, 4, 2, 3, 5, 2, 4, 3, 6]} />}
        />
      </Specimen>
      <Grid min="lg">
        <Specimen name="ConnectCard · Segmented accent · CopyCode">
          <ConnectCard title="Search from your agent" badge={<Pill tone="black">MCP</Pill>} snippets={mcpSnippets()} />
        </Specimen>
        <Specimen name="CopyCode · one line and block">
          <Stack gap={2}>
            <CopyCode label="endpoint" code="https://openround.example/api/mcp" />
            {config && <CopyCode label="config" code={config.code} />}
          </Stack>
        </Specimen>
      </Grid>
      <Grid min="lg">
        <Specimen name="AccountKey · no key yet (/connect)">
          <AccountKey prefix={null} lastUsed={null} />
        </Specimen>
        <Specimen name="AccountKey · key just made: shown once, snippets carry it">
          <AccountKey prefix="ork_demo00" lastUsed={null} demoKey="ork_demo00ExampleKeyNotReal000000" />
        </Specimen>
      </Grid>
      <Specimen name="Button plain · same-tab link, never prefetched (sign in, sign out, checkout)">
        <Row gap={2}>
          <Button plain variant="primary" href="#">Continue with GitHub</Button>
          <Button plain href="#">Continue with Google</Button>
        </Row>
      </Specimen>
      <Specimen name="Button submit · posts its form (OAuth consent: Allow)">
        <form action="#" method="post">
          <Button submit variant="primary">Allow</Button>
        </form>
      </Specimen>
      <Specimen name="Billing · upgrade and card buttons (open the Stripe Payment Element on click; need sign-in)">
        <Row gap={2} wrap>
          <PaymentForm mode="subscribe" publishableKey={process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ""} priceLabel="$3.99/month" />
          <PaymentForm mode="card" publishableKey={process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ""} priceLabel="$3.99/month" />
        </Row>
      </Specimen>
      <Specimen name="Billing · cancel with confirm, and resume">
        <Row gap={4} wrap>
          <CancelControl cancelAtEnd={false} endLabel="Jan 3, 2027" />
          <CancelControl cancelAtEnd endLabel="Jan 3, 2027" />
        </Row>
      </Specimen>
      <Specimen name="NeedsInfo · core facts missing (complete pages render nothing)">
        <Row gap={2}>
          <NeedsInfo show />
        </Row>
      </Specimen>
      <Specimen name="MissingInfo · what a page lacks + Add info (prefilled edit form)">
        <MissingInfo missing={["Founders", "Funding", "Headquarters", "Social links"]} href="#" />
      </Specimen>
      <Specimen name="Logo · stored image, monogram fallback">
        <Row gap={3}>
          <Logo name={s.name} hue={s.hue} src={s.logo} size="lg" />
          <Logo name={s.name} hue={s.hue} src={s.logo} />
          <Logo name={s.name} hue={s.hue} src={s.logo} size="sm" />
          <Logo name="No Logo Yet" hue="ink" size="lg" />
          <Logo name="No Logo Yet" hue="ink" />
        </Row>
      </Specimen>
      <Grid min="lg">
        <Specimen name="SearchBox md · nav">
          <SearchBox placeholder="Search startups, investors, people" />
        </Specimen>
        <Specimen name="ExternalLinks · chips">
          <ExternalLinks label="Links" links={[{ label: "Careers", href: s.links.careers }, { label: "X", href: s.links.x }, { label: "LinkedIn", href: s.links.linkedin }, { label: "GitHub", href: s.links.github }, { label: "YouTube", href: s.links.youtube }]} />
        </Specimen>
      </Grid>
      <Specimen name="ExternalLinks tiles · mark above label (dossier) · missing URLs drop out">
        <ExternalLinks
          label="Links"
          tiles
          links={[
            { label: host, href: s.links.website, icon: Globe },
            { label: "Careers", href: s.links.careers, icon: Briefcase },
            { label: "X", href: s.links.x, icon: XMark },
            { label: "LinkedIn", href: s.links.linkedin, icon: LinkedInMark },
            { label: "GitHub", href: s.links.github, icon: GitHubMark },
            { label: "Instagram", href: "https://www.instagram.com/", icon: InstagramMark },
            { label: "YouTube", href: s.links.youtube, icon: YouTubeMark },
            { label: "blog.example.com", href: "https://example.com/" },
          ]}
        />
      </Specimen>
      <Specimen name="SiteShot · homepage capture (collect:shots) · none stored renders nothing">
        <Grid min="lg">
          {shot && <SiteShot src={shot.src} href={s.links.website} host={host} captured={month(shot.retrieved)} />}
        </Grid>
      </Specimen>
      <Specimen name="Crumbs · PageHead">
        <Stack gap={4}>
          <Crumbs items={[{ label: "Categories", href: "/#categories" }, { label: s.category.name, href: `/c/${s.category.slug}` }, { label: s.name }]} />
          <PageHead lead={<Logo name={s.name} hue={s.hue} size="lg" src={s.logo} />} title={s.name} sub={s.oneLiner} end={<Button href={s.links.website} icon={ExternalLink}>{host}</Button>} />
        </Stack>
      </Specimen>
      <Specimen name="CategoryCard">
        <Grid min="sm">
          {tracked.map((c) => (
            <CategoryCard key={c.category.slug} name={c.category.name} label={c.category.label} href={`/c/${c.category.slug}`} count={c.count} raised={c.raised} mix={c.mix} top={c.top.map((x) => ({ name: x.name, hue: x.hue, logo: x.logo }))} />
          ))}
        </Grid>
      </Specimen>
      <Specimen name="CategoryExplorer · ToggleChips · FilterField · rows per page (state in the URL) · first 50 rows embedded, the rest load on search, filter, sort or a later page">
        <Card flush>
          <Suspense fallback={null}>
            <CategoryExplorer label="Neurotech startups" stages={["Pre-seed", "Seed", "Series A", "Series B", "Series C", "Series D+", "Undisclosed"]} regions={REGION_OPTIONS} first={neuro.slice(0, FIRST_ROWS)} total={neuro.length} src="/rows/c/neurotech" counts={categoryCounts(neuro)} />
          </Suspense>
        </Card>
      </Specimen>
      <Specimen name="ChangeLog · one line: when the page last changed, its full history on GitHub (startup, investor and person pages)">
        {(() => {
          const h = historyOf(`data/startups/${s.slug}.yaml`);
          return h ? <ChangeLog changes={h.changes} fullUrl={h.fullUrl} /> : <Text size="small" tone="muted">Run npm run data:history to fill this</Text>;
        })()}
      </Specimen>
      <Specimen name="ChangeLog · community contributions listed under it (avatar from GitHub, @login, Contributor pill, opens their profile); maintainer commits are not">
        <ChangeLog
          fullUrl="#"
          changes={[
            { sha: "a1", date: "2026-11-27", author: "@octocat", subject: "Series D round sourced", url: "/u/octocat", by: "octocat", avatar: "https://github.com/octocat.png?size=64" },
            { sha: "a2", date: "2026-11-20", author: "@mira-k", subject: "Founders added (no avatar: monogram)", url: "/u/mira-k", by: "mira-k" },
            { sha: "a3", date: "2026-11-18", author: "Maintainer", subject: "Enrich batch k000", url: "#" },
          ]}
        />
      </Specimen>
      <Specimen name="RoundTile in Grid (phone: strip) · latest rounds on /investors (lead pills link to investors; on phones one sideways row)">
        <Grid min="sm" phone="strip">
          {(await latestRounds(4)).map(({ startup: x, round: r }) => {
            const leads = r.participants.filter((p) => p.lead);
            const shown = (leads.length ? leads : r.participants).slice(0, 2);
            return <RoundTile key={r.id} name={x.name} hue={x.hue} logo={x.logo} href={`/s/${x.slug}`} sub={x.category.name} round={r.round} amount={r.amount !== null ? money(r.amount) : "Undisclosed"} date={month(r.date)} investors={shown.map((p) => ({ name: p.investor.name, href: p.investor.href, kind: p.investor.type }))} more={r.participants.length - shown.length} />;
          })}
        </Grid>
      </Specimen>
      <Specimen name="RoundRow · latest rounds on the home page (on phones the stage joins the date line)">
        <Card flush>
          <List>
            {(await latestRounds(4)).map(({ startup: x, round: r }) => (
              <RoundRow key={r.id} name={x.name} hue={x.hue} logo={x.logo} href={`/s/${x.slug}`} sub={x.oneLiner} round={r.round} amount={r.amount !== null ? money(r.amount) : null} date={month(r.date)} />
            ))}
          </List>
        </Card>
      </Specimen>
      <Specimen name="ChipLinks strip · category navigation: one sideways line on phones, the current one first">
        <ChipLinks label="Categories" strip items={(await getCategories()).slice(0, 12).map((c, i) => ({ label: c.name, href: `/c/${c.slug}`, on: i === 4 }))} />
      </Specimen>
      <Specimen name="InvestorExplorer · type Segmented · sector ToggleChips (counted from rounds)">
        <Card flush>
          <Suspense fallback={null}>
            <InvestorExplorer label="Investors" first={firms.slice(0, FIRST_ROWS)} total={firms.length} src="/rows/investors.json" sectors={sectorCounts(firms)} categories={(await getCategories()).map((c) => ({ slug: c.slug, name: c.name }))} />
          </Suspense>
        </Card>
      </Specimen>
      <Specimen name="PeopleExplorer · role Segmented">
        <Card flush>
          <Suspense fallback={null}>
            <PeopleExplorer label="People" first={persons.slice(0, FIRST_ROWS)} total={persons.length} src="/rows/people.json" />
          </Suspense>
        </Card>
      </Specimen>
      <Specimen name="People variants (design review) · ActiveStrip · PersonTile · PersonCompanies / PersonLatest cells (/people?view=rich|cards|active)">
        <Card flush>
          <ActiveStrip people={persons.filter((r) => r.recent > 0).sort((a, b) => b.recent - a.recent).slice(0, 6)} />
        </Card>
        <Grid min="md">
          {[persons[0], persons.find((r) => !r.deals && r.built.length), persons.find((r) => !r.deals && !r.built.length && r.firm)].filter((r) => r !== undefined).map((r) => <PersonTile key={r.id} r={r} />)}
        </Grid>
      </Specimen>
      <Specimen name="StartupTable · EmptyState">
        <Grid min="lg">
          <Card flush>
            <StartupTable label="Startups" rows={rows.slice(0, 12).map((x) => ({ id: x.slug, name: x.name, hue: x.hue, logo: x.logo, hq: x.hq, oneLiner: x.oneLiner, tier: x.tier, stage: x.stage, valuation: x.valuation, raised: x.raised, href: `/s/${x.slug}` }))} />
          </Card>
          <Card>
            <EmptyState icon={Inbox} title="No quantum computing startups yet" action={<Button size="sm" variant="primary">Suggest one</Button>} />
          </Card>
        </Grid>
      </Specimen>
      <Specimen name="FundingTimeline · InvestorLegend (past six investors a line folds behind +N more)">
        <Card>
          <CardHead title="Funding" sub={`${money(s.raised ?? 0)} raised`} end={<InvestorLegend />} />
          <FundingTimeline
            rounds={s.rounds.slice(0, 3).reverse().map((r) => ({
              id: r.id,
              round: r.round,
              date: day(r.date),
              amount: r.amount !== null ? money(r.amount) : null,
              valuation: r.valuation !== null ? `${money(r.valuation)} ${r.basis}-money` : null,
              participants: r.participants.map((p) => ({ name: p.investor.name, href: p.investor.href, kind: p.investor.type, lead: p.lead })),
              source: { label: r.source.publisher, href: r.source.url },
            }))}
          />
        </Card>
      </Specimen>
      {accel && (
        <Specimen name="PortfolioTable · paged: sorted on the server (?sort=), first rows sent, LoadMore table footer">
          <Card flush>
            <PortfolioTable label={`${accel.investor.name} deals`} rows={dealRows(accel.deals.slice(0, 5))} paged={{ sort: { key: "date", dir: "desc" }, query: "", more: <LoadMore table shown={Math.min(5, accel.deals.length)} total={accel.deals.length} href={`/investors/${accel.investor.slug}?tab=portfolio&show=50`} /> }} />
          </Card>
        </Specimen>
      )}
      {accel && (
        <Specimen name="TabLinks · tabs in the URL (?tab=): only the open tab renders">
          <TabLinks label="Firm view" tabs={[{ label: "Overview", href: `/investors/${accel.investor.slug}`, on: true }, { label: "Portfolio", href: `/investors/${accel.investor.slug}?tab=portfolio`, on: false }]} />
        </Specimen>
      )}
      {accel && (
        <Specimen name="PortfolioTable · investor and angel deals">
          <Card flush>
            <PortfolioTable label={`${accel.investor.name} deals`} rows={accel.deals.map((d) => ({ id: d.round.id, name: d.startup.name, hue: d.startup.hue, logo: d.startup.logo, href: `/s/${d.startup.slug}`, category: d.startup.category.name, round: d.round.round, date: month(d.round.date), dateKey: d.round.date, amount: d.round.amount, lead: d.lead }))} />
          </Card>
        </Specimen>
      )}
      <Grid min="lg">
        {brett && (
          <Specimen name="ExperienceList · person page">
            <Card>
              <CardHead title="Experience" />
              <ExperienceList items={brett.experience.map((e) => ({ org: e.org, title: e.role, years: e.from ? `${month(e.from)} – ${e.to ? month(e.to) : "now"}` : "", outcome: e.outcome }))} />
            </Card>
          </Specimen>
        )}
        {accel && (
          <Specimen name="EntityList · co-investors, team, alumni">
            <Card>
              <CardHead title="Co-investors" />
              <EntityList items={accel.coinvestors.slice(0, 5).map((c) => ({ name: c.investor.name, href: c.investor.href, hue: c.investor.hue, logo: c.investor.logo, sub: c.investor.type === "person" ? "Angel" : "Fund", face: c.investor.type === "person", end: <Pill tone="well">{`${c.count}×`}</Pill> }))} />
            </Card>
          </Specimen>
        )}
        <Specimen name="EntityList · limit: first rows, then Show all N (links to the full list) · LoadMore">
          <Stack gap={4}>
            <Card>
              <CardHead title="Startups" />
              <EntityList limit={3} more={`/c/${s.category.slug}`} items={rows.slice(0, 12).map((r) => ({ name: r.name, href: `/s/${r.slug}`, hue: r.hue, logo: r.logo, sub: r.oneLiner }))} />
            </Card>
            <Card>
              <CardHead title="Alumni in the tracker" />
              <EntityList items={rows.slice(0, 3).map((r) => ({ name: r.name, href: `/s/${r.slug}`, hue: r.hue, logo: r.logo, sub: r.oneLiner }))} />
              <LoadMore shown={3} total={rows.length} href={`/c/${s.category.slug}`} />
            </Card>
          </Stack>
        </Specimen>
        {accel && (
          <Specimen name="EntityList · flush card: rows inset to the head">
            <Card flush>
              <CardHead pad title="Co-investors" sub="Flush card, padded head" />
              <EntityList items={accel.coinvestors.slice(0, 5).map((c) => ({ name: c.investor.name, href: c.investor.href, hue: c.investor.hue, logo: c.investor.logo, sub: c.investor.type === "person" ? "Angel" : "Fund", face: c.investor.type === "person", end: <Pill tone="outline">{`${c.count}×`}</Pill> }))} />
            </Card>
          </Specimen>
        )}
      </Grid>
      <Grid min="lg">
        <Specimen name="RoleTracker · search, function, location · company: save per row">
          <Card>
            <CardHead title="Open roles" sub={`${s.roles.length} open`} />
            <RoleTracker pageSize={4} roles={s.roles.map((r) => ({ title: r.title, team: r.team.replace(/ Department$/, ""), location: r.location, remote: r.remote, url: r.url, seen: month(r.firstSeen), category: r.category, locations: r.locations }))} teams={[{ label: "Engineering", value: 30 }, { label: "GTM", value: 14 }, { label: "Operations", value: 7 }]} company={s.name} />
          </Card>
        </Specimen>
        {wide && (
          <Specimen name="RoleTracker · src: first 8 roles embedded, the rest load on search, filter or a later page">
            <Card>
              <CardHead title="Open roles" sub={`${wide.roles.length} open`} />
              <RoleTracker pageSize={4} roles={roleRows(wide).slice(0, 8)} total={wide.roles.length} facets={roleFacets(roleRows(wide))} src={`/rows/roles/${wide.slug}`} teams={[]} />
            </Card>
          </Specimen>
        )}
        <Specimen name="RoleItem · company · save · closed (saved roles)">
          <Card>
            <CardHead title="Roles" sub="Saved" />
            <List>
              {[s, wide].flatMap((c) => (c ? c.roles.slice(0, 2).map((r) => <RoleItem key={r.url} title={r.title} team={r.team.replace(/ Department$/, "")} location={r.location} remote={r.remote} url={r.url} seen={month(r.firstSeen)} company={{ name: c.name, hue: c.hue, logo: c.logo }} save={<SaveToggle name={r.title} size="sm" initial />} />) : []))}
              {s.roles[2] && <RoleItem title={s.roles[2].title} team={s.roles[2].team} location={s.roles[2].location} remote={s.roles[2].remote} url={s.roles[2].url} seen={month(s.roles[2].firstSeen)} company={{ name: s.name, hue: s.hue, logo: s.logo }} closed save={<SaveToggle name={s.roles[2].title} size="sm" initial />} />}
            </List>
          </Card>
        </Specimen>
        <Specimen name="EntityList · control: saved companies, one no longer listed">
          <Card>
            <CardHead title="Companies" sub="Saved" />
            <EntityList
              items={[
                ...rows.slice(0, 2).map((r) => ({ name: r.name, href: `/s/${r.slug}`, hue: r.hue, logo: r.logo, sub: r.oneLiner, end: <StageBadge stage={r.stage} />, control: <SaveToggle name={r.name} size="sm" initial /> })),
                { key: "gone", name: "Renamed or removed", hue: "well" as const, sub: "No longer listed", control: <SaveToggle name="Renamed or removed" size="sm" initial /> },
              ]}
            />
          </Card>
        </Specimen>
        <Specimen name="SavedLists · this browser's saved items (profile)">
          <SavedLists />
        </Specimen>
        <Specimen name="ArticleList · news and media">
          <Card>
            <CardHead title="News" />
            <ArticleList pageSize={4} items={s.news.map((a) => ({ ...a, date: day(a.date) }))} />
            <ArticleList showType items={s.media.map((a) => ({ ...a, date: day(a.date) }))} />
          </Card>
        </Specimen>
        <Specimen name="HeadcountView · one reading, then a line">
          <Stack gap={4}>
            <Card size="sm">
              <HeadcountView points={[{ label: "Oct 2026", count: 200, source: "Modal" }]} />
            </Card>
            <Card size="sm">
              <HeadcountView points={[{ label: "Feb 2024", count: 80, source: "TechCrunch" }, { label: "Sep 2025", count: 260, source: "Press" }, { label: "Nov 2026", count: 410, source: "LinkedIn" }]} />
            </Card>
          </Stack>
        </Specimen>
        <Specimen name="SourceList · Facts · Prose">
          <Card size="sm">
            <Facts items={[{ label: "Founded", value: s.founded }, { label: "HQ", value: s.hq }, { label: "Last verified", value: day(s.lastVerified) }]} />
            <SourceList items={s.sources.slice(0, 3).map((x) => ({ title: x.title, url: x.url, meta: `${x.publisher} · retrieved ${day(x.retrieved)}` }))} />
            <Prose paragraphs={s.description.slice(0, 1)} />
          </Card>
        </Specimen>
      </Grid>
    </Group>
  );
}
