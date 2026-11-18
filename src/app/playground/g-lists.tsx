import { Banknote, Handshake, Newspaper, UserPlus } from "lucide-react";
import { Compare, FeedItem, LeaderRow, money, RoundTimeline } from "@/design/ui-blocks";
import { Card, CardHead, List } from "@/design/ui-page";
import { Button, Delta, Grid, Pill, Text } from "@/design/ui";
import { Segmented } from "@/design/interactive";
import { COMPANIES, ROUNDS } from "./data";
import { Group, Specimen } from "./specimen";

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
      <Text size="micro" tone="faint">All companies and investors are fictional.</Text>
    </Group>
  );
}
