import { Banknote, Handshake, Newspaper, UserPlus } from "lucide-react";
import { Compare, FeedItem, LeaderRow, money, RoundTimeline } from "@/design/ui-blocks";
import { ContributorBoard, type Contributor } from "@/design/contributors";
import { Card, CardHead, List, Steps } from "@/design/ui-page";
import { Button, Delta, Grid, Pill, Text } from "@/design/ui";
import { Segmented } from "@/design/interactive";
import { COMPANIES, ROUNDS } from "./data";
import { Group, Specimen } from "./specimen";

const PEOPLE: Contributor[] = [
  ["mira-k", 142, 18, 9, "2026-11-17"],
  ["devon.l", 96, 12, 4, "2026-11-16"],
  ["tomasz", 61, 9, 2, "2026-11-12"],
  ["ana-r", 34, 6, 0, "2026-11-02"],
  ["jules", 20, 4, 1, "2026-10-21"],
  ["priya-s", 11, 2, 0, "2026-09-30"],
].map(([name, score, contributions, startupsAdded, lastActive]) => ({ key: name as string, name: name as string, profile: name === "mira-k" ? "/u/mira-k" : undefined, score: score as number, contributions: contributions as number, startupsAdded: startupsAdded as number, lastActive: lastActive as string }));
const BOARDS = { all: PEOPLE, month: PEOPLE.slice(0, 5), week: PEOPLE.slice(1, 3) };
const FORMULA = "5 per merged PR · 10 per startup added · 3 per person or investor added · 1 per file fixed (max 20 per PR)";

const byGrowth = [...COMPANIES].sort((a, c) => c.growth - a.growth).slice(0, 6);
const [lumen, mirelle, kiln] = [COMPANIES[0], COMPANIES[9], COMPANIES[1]];

export function Lists() {
  return (
    <Group id="lists" index="07" title="Lists">
      <Grid min="lg">
        <Specimen name="Leaderboard">
          <Card flush>
            <CardHead pad title="Fastest growing" sub="Headcount, 90 days" end={<Segmented label="Sort" options={["Headcount", "Capital", "Web"] as const} />} />
            <List>
              {byGrowth.map((c, i) => (
                <LeaderRow key={c.id} rank={i + 1} c={c} value={`${c.headcount}`} sub={<Delta value={c.growth} />} />
              ))}
            </List>
          </Card>
        </Specimen>
        <Specimen name="RoundTimeline">
          <Card>
            <CardHead title="Lumenwork rounds" sub={`${money(182)} raised across 4 rounds`} end={<Button size="sm">All rounds</Button>} />
            <RoundTimeline rounds={[...ROUNDS].reverse()} />
          </Card>
        </Specimen>
        <Specimen name="FeedItem · activity">
          <Card>
            <CardHead title="Activity" sub="Your watchlist" end={<Pill tone="accent">3 new</Pill>} />
            <div>
              <FeedItem icon={Banknote} company="Lumenwork" hue="ink" time="2h" meta={<Pill tone="positive">$120M</Pill>}>
                <b>Lumenwork</b> closed a Series B led by Northgate Ventures
              </FeedItem>
              <FeedItem icon={UserPlus} company="Synapse Forge" hue="coral" time="5h">
                <b>Synapse Forge</b> hired a VP Clinical from a top-5 medtech
              </FeedItem>
              <FeedItem icon={Handshake} company="Kiln Compute" hue="black" time="1d" meta={<Pill tone="outline">Partnership</Pill>}>
                <b>Kiln Compute</b> signed a 40 MW capacity deal in Texas
              </FeedItem>
              <FeedItem icon={Newspaper} company="Ledgerline" hue="pink" time="2d" meta={<Pill tone="negative">− 4.8%</Pill>}>
                <b>Ledgerline</b> cut 6 roles in its lending team
              </FeedItem>
            </div>
          </Card>
        </Specimen>
      </Grid>
      <Grid min="lg">
        <Specimen name="ContributorBoard · podium + ranked rows · profile links">
          <Card flush>
            <ContributorBoard boards={BOARDS} formula={FORMULA} sub="Merged PRs · hourly" />
          </Card>
        </Specimen>
        <Specimen name="ContributorBoard · empty">
          <Card flush>
            <ContributorBoard boards={{ all: [], month: [], week: [] }} formula={FORMULA} empty={<Button variant="primary">Suggest a startup</Button>} />
          </Card>
        </Specimen>
        <Specimen name="Steps">
          <Card>
            <CardHead title="How an edit lands" />
            <Steps
              items={[
                { title: "Find a source", sub: "Public page, URL + date" },
                { title: "Edit the YAML", sub: "In GitHub, no install" },
                { title: "Checks run", sub: "Schema, sources, refs" },
                { title: "Review + merge", sub: "A maintainer approves" },
                { title: "You rank", sub: "Board updates hourly" },
              ]}
            />
          </Card>
        </Specimen>
      </Grid>
      <Specimen name="Compare">
        <Card flush>
          <CardHead pad title="Compare" sub="Inference and compute" end={<Button size="sm" variant="primary">Add company</Button>} />
          <Compare
            companies={[lumen, mirelle, kiln]}
            metrics={[
              { label: "Raised", values: [money(lumen.raised), money(mirelle.raised), money(kiln.raised)], best: 2 },
              { label: "Valuation", values: ["$1.4B", "$420M", "$5.2B"], best: 2 },
              { label: "People", values: ["146", "71", "410"], best: 2 },
              { label: "90d growth", values: ["+38.2%", "+28.7%", "+21.4%"], best: 0 },
              { label: "Capital / head", values: ["$1.2M", "$0.9M", "$1.6M"], best: 2 },
              { label: "Founded", values: ["2023", "2024", "2021"] },
            ]}
          />
        </Card>
      </Specimen>
      <Text size="micro" tone="faint">All companies, investors and contributors are fictional.</Text>
    </Group>
  );
}
