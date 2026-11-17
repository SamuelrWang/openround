import { Download, FileSpreadsheet, Flag, GitPullRequest, Plus } from "lucide-react";
import type { Metadata } from "next";
import { fileUrl, issueUrl, REPO_URL } from "@/config";
import { getInvestors, getStartups } from "@/data";
import { Card, CardBar, CardHead, List, ListRow, PageHead } from "@/design/ui-page";
import { Button, Page, Row, Split, Stack, Text } from "@/design/ui";

export const metadata: Metadata = { title: "Data · Atlas" };

const TABLES = ["startups", "people", "team", "rounds", "roundparticipants", "investors", "funds", "affiliations", "programs", "headcount", "news", "roles", "sources", "categories", "leads"];

export default async function DataPage() {
  const [startups, investors] = await Promise.all([getStartups(), getInvestors()]);
  return (
    <Page>
      <PageHead title="Open data" sub={`${startups.length} startups · ${investors.length} investors · CC BY 4.0`} end={<Button href={REPO_URL} variant="primary" icon={GitPullRequest}>GitHub</Button>} />
      <Split>
        <Stack gap={4}>
          <Card flush>
            <CardHead pad title="Downloads" sub="Rebuilt from the repository on every deploy" />
            <List>
              <ListRow end={<Button href="/data/startups.xlsx" size="sm" icon={Download} download>startups.xlsx</Button>}>
                <Text weight="medium">Workbook</Text>
                <Text size="small" tone="muted">One sheet per table</Text>
              </ListRow>
              <ListRow end={<Button href="/data/startups.json" size="sm" icon={Download} download>startups.json</Button>}>
                <Text weight="medium">JSON</Text>
                <Text size="small" tone="muted">Everything, nested as in the YAML</Text>
              </ListRow>
            </List>
            <CardBar line>
              <Row gap={1} wrap>
                {TABLES.map((t) => (
                  <Button key={t} href={`/data/csv/${t}.csv`} size="sm" variant="ghost" icon={FileSpreadsheet} download>{`${t}.csv`}</Button>
                ))}
              </Row>
            </CardBar>
          </Card>
        </Stack>
        <Card>
          <CardHead title="Contribute" />
          <Stack gap={2}>
            <Button href={issueUrl("new-startup.yml")} icon={Plus}>Suggest a startup</Button>
            <Button href={issueUrl("correction.yml")} icon={Flag}>Report a correction</Button>
            <Button href={fileUrl("CONTRIBUTING.md")} variant="ghost">Contributing guide</Button>
            <Button href={fileUrl("docs/RESEARCH.md")} variant="ghost">Research method</Button>
          </Stack>
        </Card>
      </Split>
    </Page>
  );
}
