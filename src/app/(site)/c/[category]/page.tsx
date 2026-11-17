import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCategories, getCategory, startupsIn } from "@/data";
import { StartupTable } from "@/design/tracker-table";
import { money } from "@/design/ui-blocks";
import { Card, ChipLinks, Crumbs, PageHead } from "@/design/ui-page";
import { Page } from "@/design/ui";

export function generateStaticParams() {
  return getCategories().map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/c/[category]">): Promise<Metadata> {
  const c = getCategory((await params).category);
  return { title: c ? `${c.name} startups · Atlas` : "Not found" };
}

export default async function CategoryPage({ params }: PageProps<"/c/[category]">) {
  const { category: slug } = await params;
  const category = getCategory(slug);
  if (!category) notFound();
  const list = startupsIn(slug);
  const raised = list.reduce((a, s) => a + s.raised, 0);
  return (
    <Page>
      <Crumbs items={[{ label: "Categories", href: "/" }, { label: category.name }]} />
      <PageHead title={category.name} sub={`${category.label} · ${list.length} startups · ${money(raised)} raised`} />
      <ChipLinks label="Categories" items={getCategories().map((c) => ({ label: c.name, href: `/c/${c.slug}`, on: c.slug === slug, count: startupsIn(c.slug).length }))} />
      <Card flush>
        <StartupTable
          label={`${category.name} startups`}
          rows={list.map((s) => ({ id: s.slug, name: s.name, hue: s.hue, hq: s.hq, oneLiner: s.oneLiner, stage: s.stage, valuation: s.valuation, raised: s.raised, href: `/s/${s.slug}` }))}
        />
      </Card>
    </Page>
  );
}
