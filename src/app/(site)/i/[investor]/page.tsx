import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getInvestor, getInvestors, INVESTOR_LABEL } from "@/data";
import { money } from "@/design/ui-blocks";
import { Card, CardHead, Crumbs, List, ListRow, PageHead } from "@/design/ui-page";
import { Button, Identity, Logo, Page, Pill, Row, StageBadge } from "@/design/ui";

export async function generateStaticParams() {
  return (await getInvestors()).map((i) => ({ investor: i.slug }));
}

export async function generateMetadata({ params }: PageProps<"/i/[investor]">): Promise<Metadata> {
  const r = await getInvestor((await params).investor);
  return { title: r ? `${r.investor.name} · Atlas` : "Not found" };
}

export default async function InvestorPage({ params }: PageProps<"/i/[investor]">) {
  const r = await getInvestor((await params).investor);
  if (!r) notFound();
  const { investor: i, portfolio } = r;
  const led = portfolio.filter((p) => p.entry!.led.length).length;
  return (
    <Page>
      <Crumbs items={[{ label: "Startups", href: "/" }, { label: i.name }]} />
      <PageHead
        lead={<Logo name={i.name} hue={i.hue} size="lg" face />}
        title={i.name}
        sub={`${INVESTOR_LABEL[i.type]} · ${portfolio.length} tracked ${portfolio.length === 1 ? "company" : "companies"}${led ? ` · led ${led}` : ""}`}
        end={i.website ? <Button href={i.website} icon={ExternalLink}>{new URL(i.website).host.replace(/^www\./, "")}</Button> : undefined}
      />
      <Card flush>
        <CardHead pad title="Portfolio" />
        <List>
          {portfolio.map(({ startup: s, rounds, programs }) => (
            <ListRow
              key={s.slug}
              href={`/s/${s.slug}`}
              end={
                <Row gap={1} wrap>
                  {programs.map((p) => (
                    <Pill key={p.batch} tone="info">{p.batch || "Program"}</Pill>
                  ))}
                  {rounds.map((rd) => {
                    const lead = rd.participants.find((p) => p.investor.slug === i.slug)?.lead;
                    return lead ? <Pill key={rd.id} tone="black">{`Led ${rd.round}`}</Pill> : <StageBadge key={rd.id} stage={rd.round} />;
                  })}
                </Row>
              }
            >
              <Identity name={s.name} hue={s.hue} sub={`${s.category.name} · ${s.valuation !== null ? money(s.valuation) : "valuation undisclosed"}`} size="sm" />
            </ListRow>
          ))}
        </List>
      </Card>
    </Page>
  );
}
