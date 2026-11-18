/**
 * The public half of a profile, shared by /profile (yours) and /u/[handle] (anyone's), so the two can't
 * drift. Composes src/design only. Data is the MOCK in ./mock-profile.ts.
 */
import { Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { getCategories } from "@/data";
import { Figure } from "@/design/ui-data";
import { day, EntityList, month } from "@/design/ui-blocks";
import { Card, CardHead, ExternalLinks, Facts, InkPanel, PageHead } from "@/design/ui-page";
import { Between, Button, Logo, PillLink, ProfileLinks, Row, Split, Stack, Text, Pill, type PillTone } from "@/design/ui";
import { mockContributions, mockStats, type MockProfile } from "./mock-profile";

const KIND_TONE: Record<string, PillTone> = { Added: "positive", Fixed: "well", Sourced: "info" };

const host = (url: string) => new URL(url).host.replace(/^www\./, "");

/** Header: avatar, name, handle + role + place, X/LinkedIn, then the caller's actions. */
export function ProfileHead({ p, actions }: { p: MockProfile; actions?: ReactNode }) {
  return (
    <>
      <PageHead
        lead={<Logo name={p.name} hue={p.hue} size="xl" face />}
        title={p.name}
        sub={[`@${p.handle}`, p.role, p.location].join(" · ")}
        end={
          <>
            <ProfileLinks name={p.name} x={p.links.x} linkedin={p.links.linkedin} size="md" />
            {actions}
          </>
        }
      />
      <ExternalLinks
        label="Links"
        links={[
          ...(p.links.website ? [{ label: host(p.links.website), href: p.links.website }] : []),
          ...(p.links.github ? [{ label: "GitHub", href: p.links.github }] : []),
          ...(p.links.other ?? []),
        ]}
      />
    </>
  );
}

/** Body: rank panel + recent contributions, About on the side. `aside` adds cards under About. */
export async function ProfileBody({ p, aside }: { p: MockProfile; aside?: ReactNode }) {
  const [stats, recent, categories] = await Promise.all([mockStats(p), mockContributions(p), getCategories()]);
  const focus = p.focus.map((slug) => categories.find((c) => c.slug === slug)).filter((c) => c !== undefined);
  return (
    <Split>
      <Stack gap={4}>
        <InkPanel
          foot={[
            { value: String(stats.edits), label: "Accepted edits" },
            { value: String(stats.startupsAdded), label: "Startups added" },
            { value: String(stats.factsSourced), label: "Facts sourced" },
          ]}
        >
          <Between>
            <Figure value={stats.rank ? `#${stats.rank}` : "—"} size="display" label={`of ${stats.of} contributors · ${stats.score.toLocaleString("en-US")} points`} onInk />
            <Button href="/contribute" variant="onInk" size="sm" icon={Trophy}>Leaderboard</Button>
          </Between>
        </InkPanel>

        <Card>
          <CardHead title="Recent contributions" />
          <EntityList
            items={recent.map((r) => ({
              name: r.startup.name,
              href: `/s/${r.startup.slug}`,
              hue: r.startup.hue,
              logo: r.startup.logo,
              sub: `${r.what} · ${r.startup.category.name}`,
              end: (
                <>
                  <Pill tone={KIND_TONE[r.kind]}>{r.kind}</Pill>
                  <Text size="micro" tone="faint">{day(r.date)}</Text>
                </>
              ),
            }))}
          />
        </Card>
      </Stack>

      <Stack gap={4}>
        <Card size="sm">
          <CardHead title="About" />
          <Text tone="text2">{p.bio}</Text>
          <Facts
            items={[
              { label: "Member since", value: month(p.joined) },
              { label: "Based in", value: p.location },
              {
                label: "Works on",
                long: true,
                value: (
                  <Row gap={1} wrap>
                    {focus.map((c) => (
                      <PillLink key={c.slug} href={`/c/${c.slug}`}>{c.name}</PillLink>
                    ))}
                  </Row>
                ),
              },
            ]}
          />
        </Card>
        {aside}
      </Stack>
    </Split>
  );
}
