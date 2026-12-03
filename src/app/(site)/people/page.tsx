import { Suspense } from "react";
import type { Metadata } from "next";
import { personRows } from "@/data/directory";
import { FIRST_ROWS } from "@/data/rows";
import { PeopleExplorer } from "@/design/directory";
import { Card, PageHead, PageLoading } from "@/design/ui-page";
import { Page } from "@/design/ui";

export const metadata: Metadata = { title: "People" };

export default async function PeopleIndex() {
  const rows = await personRows();
  return (
    <Page>
      <PageHead title="People" sub={`${rows.length.toLocaleString("en-US")} founders, investors and operators`} />
      <Card flush>
        <Suspense fallback={<PageLoading />}>
          <PeopleExplorer label="People" first={rows.slice(0, FIRST_ROWS)} total={rows.length} src="/rows/people.json" />
        </Suspense>
      </Card>
    </Page>
  );
}
