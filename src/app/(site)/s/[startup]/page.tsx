import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStartup, getStartups, related } from "@/data";
import { StarToggle } from "@/design/interactive";
import { money, month, RoundTimeline } from "@/design/ui-blocks";
import { Figure } from "@/design/ui-data";
import { Card, CardHead, ChipLinks, Crumbs, Facts, InkPanel, List, ListRow, PageHead } from "@/design/ui-page";
import { Button, Identity, Logo, Page, Prose, Row, Split, Stack, StageBadge, Text } from "@/design/ui";

export function generateStaticParams() {
  return getStartups().map((s) => ({ startup: s.slug }));
}

export async function generateMetadata({ params }: PageProps<"/s/[startup]">): Promise<Metadata> {
  const s = getStartup((await params).startup);
  return s ? { title: `${s.name} · Atlas`, description: s.oneLiner } : { title: "Not found" };
}

export default async function Dossier({ params }: PageProps<"/s/[startup]">) {
  const s = getStartup((await params).startup);
  if (!s) notFound();
  const latest = s.rounds[0];
  const primary = s.categories[0];
  const investors = s.investors.map((inv) => {
    const led = s.rounds.filter((r) => r.lead.slug === inv.slug).map((r) => r.stage);
    const joined = s.rounds.filter((r) => r.lead.slug === inv.slug || r.participants.some((p) => p.slug === inv.slug)).length;
    return { inv, led, joined };
  }).sort((a, c) => c.led.length - a.led.length || c.joined - a.joined);

  return (
    <Page>
      <Crumbs items={[{ label: "Categories", href: "/" }, { label: primary.name, href: `/c/${primary.slug}` }, { label: s.name }]} />
      <PageHead
        lead={<Logo name={s.name} hue={s.hue} size="lg" />}
        title={s.name}
        sub={s.oneLiner}
        end={
          <>
            <StarToggle name={s.name} />
            <Button href={s.website} icon={ExternalLink}>{s.website.replace("https://", "")}</Button>
          </>
        }
      />
      <Row gap={2} wrap>
        <StageBadge stage={s.stage} />
        <ChipLinks label="Categories" items={s.categories.map((c) => ({ label: c.name, href: `/c/${c.slug}` }))} />
      </Row>

      <Split asideFirst>
        <Stack gap={4}>
          <Card>
            <CardHead title="About" />
            <Prose paragraphs={s.description} />
          </Card>
          <Card>
            <CardHead title="Funding rounds" sub={`${money(s.raised)} across ${s.rounds.length} ${s.rounds.length === 1 ? "round" : "rounds"}`} />
            <RoundTimeline rounds={s.rounds.map((r) => ({ stage: r.stage, date: month(r.date), amount: r.amount, lead: r.lead.name, others: r.participants.length }))} />
          </Card>
          <Card>
            <CardHead title="Investors" />
            <List>
              {investors.map(({ inv, led, joined }) => (
                <ListRow key={inv.slug} tight end={<Text size="small" tone="muted">{`${joined} ${joined === 1 ? "round" : "rounds"}`}</Text>}>
                  <Identity name={inv.name} hue={inv.hue} face sub={led.length ? `Led ${led.join(", ")}` : "Participated"} />
                </ListRow>
              ))}
            </List>
          </Card>
        </Stack>

        <Stack gap={4}>
          <InkPanel foot={[{ value: money(s.raised), label: "Raised" }, { value: String(s.rounds.length), label: "Rounds" }, { value: String(s.investors.length), label: "Investors" }]}>
            <Figure value={s.valuation ? money(s.valuation) : "Undisclosed"} size={s.valuation ? "display" : "num"} label={`Valuation · ${latest.stage}, ${month(latest.date)}`} onInk />
          </InkPanel>
          <Card size="sm">
            <CardHead title="Founders" />
            <List>
              {s.founders.map((f) => (
                <ListRow key={f.name} tight>
                  <Identity name={f.name} sub={f.role} face hue="well" />
                </ListRow>
              ))}
            </List>
          </Card>
          <Card size="sm">
            <Facts
              items={[
                { label: "Founded", value: s.founded },
                { label: "HQ", value: s.hq },
                { label: "Last round", value: `${money(latest.amount)} · ${month(latest.date)}` },
              ]}
            />
          </Card>
          <Card size="sm">
            <CardHead title="Related" />
            <List>
              {related(s, 5).map((r) => (
                <ListRow key={r.slug} tight href={`/s/${r.slug}`} end={<StageBadge stage={r.stage} />}>
                  <Identity name={r.name} hue={r.hue} sub={r.oneLiner} size="sm" />
                </ListRow>
              ))}
            </List>
          </Card>
        </Stack>
      </Split>
    </Page>
  );
}
