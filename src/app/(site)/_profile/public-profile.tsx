/**
 * The public half of a profile, shared by /profile (yours) and /u/[handle] (anyone's), so the two can't
 * drift. Composes src/design only. Real contributors (./real-profile.ts: public GitHub data + their place on
 * the leaderboard) and the MOCK people in ./mock-profile.ts both render through it.
 */
import { Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { getCategories } from "@/data";
import { Figure } from "@/design/ui-data";
import { day, EntityList, month } from "@/design/ui-blocks";
import { Card, CardHead, ExternalLinks, Facts, InkPanel, PageHead } from "@/design/ui-page";
import { Between, Button, Logo, PillLink, ProfileLinks, Row, Split, Stack, Text, Pill, type Hue, type PillTone } from "@/design/ui";
import type { FootStat } from "@/design/ui-page";
import { mockContributions, mockStats, type MockProfile } from "./mock-profile";

const KIND_TONE: Record<string, PillTone> = { Added: "positive", Fixed: "well", Sourced: "info" };

const host = (url: string) => new URL(url).host.replace(/^www\./, "");

/** What a profile shows about the person. A MockProfile is one; real-profile.ts builds one from GitHub. */
export interface ProfileInfo {
  handle: string;
  name: string;
  hue: Hue;
  /** Photo URL (a GitHub avatar); monogram without. */
  avatar?: string;
  role?: string;
  location?: string | null;
  bio?: string | null;
  /** ISO date: when they joined (GitHub account creation for real people). */
  joined?: string;
  links: { linkedin?: string; x?: string; github?: string; website?: string; other?: { label: string; href: string }[] };
  /** Category slugs they mostly work on. */
  focus?: string[];
}

export interface ProfileStats {
  rank: number | null;
  of: number;
  score: number;
  foot: [FootStat, FootStat, FootStat];
}

export interface ProfileRecent {
  name: string;
  href: string;
  hue: Hue;
  logo?: string | null;
  sub: string;
  kind: "Added" | "Fixed" | "Sourced";
  date: string;
}

/** Header: avatar, name, handle + role + place, X/LinkedIn, then the caller's actions. */
export function ProfileHead({ p, actions }: { p: ProfileInfo; actions?: ReactNode }) {
  return (
    <>
      <PageHead
        lead={<Logo name={p.name} hue={p.hue} size="xl" face src={p.avatar} />}
        title={p.name}
        sub={[`@${p.handle}`, p.role, p.location].filter(Boolean).join(" · ")}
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

/** The mock person's stats and recent work, in the shape ProfileBody takes. */
async function mockBody(p: MockProfile): Promise<{ stats: ProfileStats; recent: ProfileRecent[] }> {
  const [s, recent] = await Promise.all([mockStats(p), mockContributions(p)]);
  return {
    stats: { rank: s.rank, of: s.of, score: s.score, foot: [{ value: String(s.edits), label: "Accepted edits" }, { value: String(s.startupsAdded), label: "Startups added" }, { value: String(s.factsSourced), label: "Facts sourced" }] },
    recent: recent.map((r) => ({ name: r.startup.name, href: `/s/${r.startup.slug}`, hue: r.startup.hue, logo: r.startup.logo, sub: `${r.what} · ${r.startup.category.name}`, kind: r.kind, date: r.date })),
  };
}

/**
 * Body: rank panel + recent contributions, About on the side. `aside` adds cards under About. Pass `data` for a
 * real contributor; without it, `p` is a MockProfile and the mock numbers are used.
 */
export async function ProfileBody({ p, data, aside }: { p: ProfileInfo; data?: { stats: ProfileStats; recent: ProfileRecent[] }; aside?: ReactNode }) {
  const [{ stats, recent }, categories] = await Promise.all([data ?? mockBody(p as MockProfile), getCategories()]);
  const focus = (p.focus ?? []).map((slug) => categories.find((c) => c.slug === slug)).filter((c) => c !== undefined);
  return (
    <Split>
      <Stack gap={4}>
        <InkPanel foot={stats.foot}>
          <Between>
            <Figure value={stats.rank ? `#${stats.rank}` : "—"} size="display" label={`of ${stats.of} contributors · ${stats.score.toLocaleString("en-US")} points`} onInk />
            <Button href="/contribute" variant="onInk" size="sm" icon={Trophy}>Leaderboard</Button>
          </Between>
        </InkPanel>

        <Card>
          <CardHead title="Recent contributions" />
          <EntityList
            empty="Nothing merged yet"
            items={recent.map((r) => ({
              name: r.name,
              href: r.href,
              hue: r.hue,
              logo: r.logo,
              sub: r.sub,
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
        {(p.bio || p.joined || p.location || focus.length > 0) && (
          <Card size="sm">
            <CardHead title="About" />
            {p.bio && <Text tone="text2">{p.bio}</Text>}
            <Facts
              items={[
                ...(p.joined ? [{ label: "Member since", value: month(p.joined.slice(0, 7)) }] : []),
                ...(p.location ? [{ label: "Based in", value: p.location }] : []),
                ...(focus.length
                  ? [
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
                    ]
                  : []),
              ]}
            />
          </Card>
        )}
        {aside}
      </Stack>
    </Split>
  );
}
