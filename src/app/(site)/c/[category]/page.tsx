import { Suspense } from "react";
import { Inbox, Plus } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { issueUrl } from "@/config";
import { getCategories, getCategory, getStartups, needsInfo, startupsIn, summarize } from "@/data";
import { CategoryExplorer } from "@/design/tracker-table";
import { REGIONS, regionOf } from "@/data/regions";
import { EntityList, money, month } from "@/design/ui-blocks";
import { Card, CardHead, ChipLinks, Crumbs, PageHead, PageLoading } from "@/design/ui-page";
import { Button, EmptyState, Page, StageBadge } from "@/design/ui";

const EXPLORER_STAGES = ["Pre-seed", "Seed", "Series A", "Series B", "Series C", "Series D+", "Undisclosed"] as const;

export async function generateStaticParams() {
  return (await getCategories()).map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/c/[category]">): Promise<Metadata> {
  const c = await getCategory((await params).category);
  return { title: c ? `${c.name} startups · Openround` : "Not found" };
}

/** The URL is read inside Suspense, so the shared App Shell stays URL-independent (Partial Prefetching). */
export default function CategoryPage({ params }: PageProps<"/c/[category]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <CategoryPageContent params={params} />
    </Suspense>
  );
}

async function CategoryPageContent({ params }: { params: PageProps<"/c/[category]">["params"] }) {
  const { category: slug } = await params;
  const category = await getCategory(slug);
  if (!category) notFound();
  const [{ active: list, exited }, categories, all] = await Promise.all([startupsIn(slug), getCategories(), getStartups()]);
  const raised = list.reduce((a, s) => a + (s.raised ?? 0), 0);
  const tracked = categories.map((c) => summarize(c, all)).filter((c) => c.count > 0 || c.category.slug === slug);

  return (
    <Page>
      <Crumbs items={[{ label: "Categories", href: "/#categories" }, { label: category.name }]} />
      <PageHead title={category.name} sub={list.length ? `${category.label} · ${list.length.toLocaleString("en-US")} startups · ${list.filter((s) => s.tier === "tracked").length} tracked · ${money(raised)} raised` : category.label} end={<Button href={issueUrl("new-startup.yml", { category: category.name })} icon={Plus} size="sm">Suggest a startup</Button>} />
      <ChipLinks label="Categories" items={tracked.map((c) => ({ label: c.category.name, href: `/c/${c.category.slug}`, on: c.category.slug === slug, count: c.count }))} />
      <Card flush>
        {list.length ? (
          <CategoryExplorer
            label={`${category.name} startups`}
            stages={EXPLORER_STAGES}
            regions={REGIONS}
            rows={list.map((s) => ({ id: s.slug, name: s.name, hue: s.hue, logo: s.logo, hq: s.hq, region: regionOf(s.hq), tags: s.tags.join(" "), oneLiner: s.oneLiner, tier: s.tier, needsInfo: needsInfo(s), stage: s.stage, valuation: s.valuation, raised: s.raised, href: `/s/${s.slug}` }))}
          />
        ) : (
          <EmptyState icon={Inbox} title={`No ${category.name.toLowerCase()} startups yet`} action={<Button href={issueUrl("new-startup.yml", { category: category.name })} variant="primary" size="sm" icon={Plus}>Suggest one</Button>} />
        )}
      </Card>
      {exited.length > 0 && (
        <Card flush>
          <CardHead pad title="Exited" sub={`${exited.length} acquired, listed or shut down`} />
          <EntityList items={exited.map((s) => ({ name: s.name, href: `/s/${s.slug}`, hue: s.hue, logo: s.logo, sub: s.exit ? `${s.exit.note} · ${month(s.exit.date)}` : s.status, end: <StageBadge stage={s.stage} /> }))} />
        </Card>
      )}
    </Page>
  );
}
