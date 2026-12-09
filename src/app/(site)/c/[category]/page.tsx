import { Suspense } from "react";
import { Inbox, Plus } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { issueUrl } from "@/config";
import { getCategories, getCategory, getStartups, startupsIn, summarize, type Startup } from "@/data";
import { categoryCounts, categoryRows, FIRST_ROWS } from "@/data/rows";
import { CategoryExplorer } from "@/design/tracker-table";
import { REGION_OPTIONS } from "@/data/regions";
import { ACTIVE_STAGES, exitLabel } from "@/data/status";
import { EntityList, money, month } from "@/design/ui-blocks";
import { Card, CardHead, ChipLinks, Crumbs, PageHead, PageLoading } from "@/design/ui-page";
import { Button, EmptyState, Page, Pill } from "@/design/ui";

export async function generateStaticParams() {
  return (await getCategories()).map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/c/[category]">): Promise<Metadata> {
  const slug = (await params).category;
  const c = await getCategory(slug);
  if (!c) return { title: "Not found" };
  const { active } = await startupsIn(slug);
  const raised = active.reduce((a, s) => a + (s.raised ?? 0), 0);
  const lead = active.slice(0, 3).map((s) => s.name);
  return {
    title: `${c.name} startups`,
    description: `${c.label}: ${active.length.toLocaleString("en-US")} ${c.name} startups${raised > 0 ? ` that have raised ${money(raised)}` : ""}${lead.length ? `, including ${lead.join(", ")}` : ""}. Funding rounds, investors and open roles, every fact sourced.`,
  };
}

/** The URL is read inside Suspense, so the shared App Shell stays URL-independent (Partial Prefetching). */
export default function CategoryPage({ params, searchParams }: PageProps<"/c/[category]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <CategoryPageContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Exited companies shown before "Show all". */
const EXITED_SHOWN = 10;

async function CategoryPageContent({ params, searchParams }: { params: PageProps<"/c/[category]">["params"]; searchParams: PageProps<"/c/[category]">["searchParams"] }) {
  const { category: slug } = await params;
  const category = await getCategory(slug);
  if (!category) notFound();
  const [{ active: list, exited }, categories, all, rows] = await Promise.all([startupsIn(slug), getCategories(), getStartups(), categoryRows(slug)]);
  const raised = list.reduce((a, s) => a + (s.raised ?? 0), 0);
  const tracked = categories.map((c) => summarize(c, all)).filter((c) => c.count > 0 || c.category.slug === slug);

  return (
    <Page>
      <Crumbs items={[{ label: "Categories", href: "/#categories" }, { label: category.name }]} />
      <PageHead title={category.name} sub={list.length ? `${category.label} · ${list.length.toLocaleString("en-US")} startups${raised > 0 ? ` · ${money(raised)} raised` : ""}` : category.label} end={<Button href={issueUrl("new-startup.yml", { category: category.name })} icon={Plus} size="sm">Suggest a startup</Button>} />
      <ChipLinks label="Categories" strip items={tracked.map((c) => ({ label: c.category.name, href: `/c/${c.category.slug}`, on: c.category.slug === slug, count: c.count }))} />
      <Card flush>
        {list.length ? (
          <CategoryExplorer label={`${category.name} startups`} stages={ACTIVE_STAGES} regions={REGION_OPTIONS} first={rows.slice(0, FIRST_ROWS)} total={rows.length} src={`/rows/c/${slug}`} counts={categoryCounts(rows)} />
        ) : (
          <EmptyState icon={Inbox} title={`No ${category.name.toLowerCase()} startups yet`} action={<Button href={issueUrl("new-startup.yml", { category: category.name })} variant="primary" size="sm" icon={Plus}>Suggest one</Button>} />
        )}
      </Card>
      {exited.length > 0 && (
        <Card flush>
          <CardHead pad title="Exited" sub={`${exited.length} acquired, listed or shut down`} />
          {exited.length > EXITED_SHOWN ? (
            <Suspense fallback={<Exited list={exited} limit={EXITED_SHOWN} slug={slug} />}>
              <ExitedFromUrl list={exited} slug={slug} searchParams={searchParams} />
            </Suspense>
          ) : (
            <Exited list={exited} />
          )}
        </Card>
      )}
    </Page>
  );
}

/** `?exited=all` lists every exited company; otherwise the first few and "Show all". */
async function ExitedFromUrl({ list, slug, searchParams }: { list: Startup[]; slug: string; searchParams: PageProps<"/c/[category]">["searchParams"] }) {
  const all = (await searchParams).exited === "all";
  return <Exited list={list} limit={all ? undefined : EXITED_SHOWN} slug={slug} />;
}

function Exited({ list, limit, slug }: { list: Startup[]; limit?: number; slug?: string }) {
  return <EntityList limit={limit} more={slug && `/c/${slug}?exited=all`} items={list.map((s) => ({ name: s.name, href: `/s/${s.slug}`, hue: s.hue, logo: s.logo, sub: s.exit ? `${s.exit.note} · ${month(s.exit.date)}` : undefined, end: <Pill tone="outline">{exitLabel(s)}</Pill> }))} />;
}
