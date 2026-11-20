import { Suspense } from "react";
import type { Metadata } from "next";
import { getCategories } from "@/data";
import { firmRows } from "@/data/directory";
import { InvestorExplorer } from "@/design/directory";
import { Card, PageHead, PageLoading } from "@/design/ui-page";
import { Page } from "@/design/ui";

export const metadata: Metadata = { title: "Investors · Openround" };

/** Filters live in the URL, so the explorer reads it inside Suspense and the page shell stays static. */
export default async function InvestorsIndex() {
  const [rows, categories] = await Promise.all([firmRows(), getCategories()]);
  const active = rows.filter((r) => r.rounds > 0).length;
  return (
    <Page>
      <PageHead title="Investors" sub={`${rows.length.toLocaleString("en-US")} firms · ${active.toLocaleString("en-US")} in tracked rounds`} />
      <Card flush>
        <Suspense fallback={<PageLoading />}>
          <InvestorExplorer label="Investors" rows={rows} categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} />
        </Suspense>
      </Card>
    </Page>
  );
}
