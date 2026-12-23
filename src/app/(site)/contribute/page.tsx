import { Flag, GitPullRequest, Pencil, Plus, UserX } from "lucide-react";
import type { Metadata } from "next";
import { fileUrl, issueUrl, REPO_BRANCH, REPO_PUBLIC, REPO_URL } from "@/config";
import { SCORE_FORMULA, type Boards, type ContributorRow } from "@/data/contributors";
import { profileHref } from "../_profile/mock-profile";
import { getLeaderboard } from "@/data/contributors-source";
import { CORE_FIELDS, getStartups, needsInfo } from "@/data";
import { EntityList, money } from "@/design/ui-blocks";
import { ContributorBoard } from "@/design/contributors";
import { Card, CardHead, ExternalLinks, Facts, PageHead, SectionHead, Steps } from "@/design/ui-page";
import { Button, Grid, Page, Pill, Row, Split, Stack } from "@/design/ui";

export const metadata: Metadata = { title: "Contribute", description: REPO_PUBLIC ? "Fix a fact or add a startup to Openround\u2019s open data on GitHub. Every confirmed fix counts toward the contributor board." : "Fix a fact or add a startup to Openround\u2019s open data. Email it with a source link; every fact is checked before it goes live." };

const WAYS = [
  { title: "Fix a fact", sub: "Edit button on every startup", icon: Pencil, href: "/#categories", cta: "Find a startup" },
  { title: "Add a startup", sub: "Name, site, one source", icon: Plus, href: issueUrl("new-startup.yml"), cta: "Suggest" },
  { title: "Report an error", sub: "Wrong fact, dead link", icon: Flag, href: issueUrl("correction.yml"), cta: "Report" },
  { title: "Request removal", sub: "Your own people page", icon: UserX, href: issueUrl("removal.yml"), cta: "Request" },
] as const;

const SOURCE_SUB = { github: "Merged PRs · updated hourly", git: "Data commits · until the repo is public", none: undefined, demo: "Sample contributors · preview" } as const;

/** Rows link to the contributor's profile: /u/<login> for real people, the sample profile for the dev demo. */
const withProfiles = (b: Boards, demo: boolean): Boards => {
  const link = (r: ContributorRow) => ({ ...r, profile: demo ? profileHref(r.login) : r.login ? `/u/${r.login}` : undefined });
  return { all: b.all.map(link), month: b.month.map(link), week: b.week.map(link) };
};

const pills = (items: string[]) => (
  <Row gap={1} wrap>
    {items.map((t) => (
      <Pill key={t}>{t}</Pill>
    ))}
  </Row>
);

const RULE_ZERO = (
  <Card>
    <CardHead title="Rule zero" sub="Nothing from memory" />
    <Facts
      items={[
        { label: "Every fact", value: "Source URL + date" },
        { label: "Best source", value: "Company, filing, press" },
        { label: "Paywalled, leaked", value: "Never" },
        { label: "LinkedIn, X scraping", value: "Never" },
      ]}
    />
  </Card>
);
const WHO_GETS_IN = (
  <Card>
    <CardHead title="Who gets in" />
    <Facts
      items={[
        { label: "All of", value: pills(["Private", "Independent", "Founded 2016+", "Builds a product", "Funding sourced"]), long: true },
        { label: "Plus one", value: pills(["$5M+ institutional", "Top accelerator", "Real press"]), long: true },
      ]}
    />
  </Card>
);

/** Startups where a contribution matters most: how many core facts are missing × how well known (log of raised). */
async function mostWanted(n: number) {
  const core = (s: Awaited<ReturnType<typeof getStartups>>[number]) => s.missing.filter((m) => (CORE_FIELDS as readonly string[]).includes(m)).length;
  const weight = (s: Awaited<ReturnType<typeof getStartups>>[number]) => core(s) * Math.log10(1 + (s.raised ?? 0)) + s.foundVia.length / 100;
  return (await getStartups()).filter((s) => s.status === "active" && needsInfo(s)).sort((a, b) => weight(b) - weight(a)).slice(0, n);
}

export default async function ContributePage() {
  const wanted = await mostWanted(10);
  return (
    <Page>
      <PageHead title="Contribute" sub={REPO_PUBLIC ? "Fix a fact, add a startup, get on the board" : "Fix a fact or add a startup, by email"} end={REPO_PUBLIC ? <Button href={REPO_URL} variant="primary" icon={GitPullRequest}>GitHub</Button> : undefined} />
      <Grid min="md" phone={2}>
        {WAYS.map((w) => (
          <Card key={w.title} size="sm">
            <CardHead title={w.title} sub={w.sub} />
            <Row>
              <Button href={w.href} size="sm" icon={w.icon}>{w.cta}</Button>
            </Row>
          </Card>
        ))}
      </Grid>
      <Card flush>
        <CardHead pad title="Most wanted" sub="Known startups missing core facts" />
        <EntityList
          items={wanted.map((s) => ({
            name: s.name,
            href: `/s/${s.slug}`,
            hue: s.hue,
            logo: s.logo,
            sub: `Missing ${s.missing.filter((m) => (CORE_FIELDS as readonly string[]).includes(m)).join(", ").toLowerCase()}`,
            end: s.raised ? <Pill tone="outline">{`${money(s.raised)} raised`}</Pill> : undefined,
          }))}
        />
      </Card>
      {REPO_PUBLIC ? <GitHubHowTo /> : <EmailHowTo />}
    </Page>
  );
}

/** The contributor board, how an issue form becomes a merged pull request, and the repo's links. */
async function GitHubHowTo() {
  const board = await getLeaderboard();
  return (
    <Split>
      <Card flush>
        <ContributorBoard
          boards={withProfiles(board.boards, board.source === "demo")}
          formula={SCORE_FORMULA}
          sub={SOURCE_SUB[board.source]}
          unit={board.source === "git" ? "commit" : "PR"}
          empty={<Button href={issueUrl("new-startup.yml")} variant="primary" icon={Plus}>Suggest a startup</Button>}
        />
      </Card>
      <Stack gap={4}>
        <Card>
          <CardHead title="How an edit lands" />
          <Steps
            items={[
              { title: "Find a source", sub: "Public page, URL + date read" },
              { title: "Suggest an edit", sub: "Prefilled form, GitHub account" },
              { title: "We check every source", sub: "Confirmed facts become a PR" },
              { title: "Review + merge", sub: "A maintainer approves" },
              { title: "You rank", sub: "Credited as co-author" },
            ]}
          />
        </Card>
        {RULE_ZERO}
        {WHO_GETS_IN}
        <Stack gap={2}>
          <SectionHead title="Links" />
          <ExternalLinks
            label="Contributor links"
            links={[
              { label: "Repository", href: REPO_URL },
              { label: "Agent guide", href: "/contribute.md" },
              { label: "Contributing guide", href: fileUrl("CONTRIBUTING.md") },
              { label: "Research method", href: fileUrl("docs/RESEARCH.md") },
              { label: "Startup files", href: `${REPO_URL}/tree/${REPO_BRANCH}/data/startups` },
              { label: "Open issues", href: `${REPO_URL}/issues` },
              { label: "Pull requests", href: `${REPO_URL}/pulls` },
            ]}
          />
        </Stack>
      </Stack>
    </Split>
  );
}

/** While the repo is private: the same rules, with suggestions sent by email and no board or credits. */
function EmailHowTo() {
  return (
    <Split>
      <Stack gap={4}>
        <Card>
          <CardHead title="How an edit lands" />
          <Steps
            items={[
              { title: "Find a source", sub: "Public page with a link" },
              { title: "Email it", sub: "Buttons here and on every page start the email" },
              { title: "We check the source", sub: "No source, no change" },
              { title: "It goes live", sub: "With the next data update" },
            ]}
          />
        </Card>
        {WHO_GETS_IN}
      </Stack>
      <Stack gap={4}>
        {RULE_ZERO}
        <Stack gap={2}>
          <SectionHead title="Links" />
          <ExternalLinks label="Contributor links" links={[{ label: "Agent guide", href: "/contribute.md" }]} />
        </Stack>
      </Stack>
    </Split>
  );
}
