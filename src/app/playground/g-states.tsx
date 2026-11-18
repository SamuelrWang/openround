import { SearchX, Star } from "lucide-react";
import { money } from "@/design/ui-blocks";
import { Figure, Sparkline } from "@/design/ui-data";
import { Card, CardHead, List, ListRow, PageLoading, Pop } from "@/design/ui-page";
import { AvatarStack, Between, Button, Delta, Grid, Identity, Row, Skeleton, StageBadge, Stack, EmptyState, Text } from "@/design/ui";
import { COMPANIES } from "./data";
import { Group, Specimen } from "./specimen";

const c = COMPANIES[0];

export function States() {
  return (
    <Group id="states" index="08" title="States">
      <Grid min="md">
        <Specimen name="Skeleton · loading rows">
          <Card flush>
            <CardHead pad title="Companies" sub="Loading" />
            <List>
              {[0, 1, 2, 3, 4].map((i) => (
                <ListRow key={i} end={<><Skeleton width="sm" /><Skeleton width="xs" /></>}>
                  <Row gap={3}>
                    <Skeleton shape="box" />
                    <Stack gap={1}>
                      <Skeleton width={i % 2 ? "md" : "lg"} />
                      <Skeleton width="sm" />
                    </Stack>
                  </Row>
                </ListRow>
              ))}
            </List>
          </Card>
        </Specimen>
        <Specimen name="EmptyState">
          <Stack gap={4}>
            <Card>
              <EmptyState icon={Star} title="No companies watched" sub="Star a company to follow its rounds" action={<Button variant="primary" size="sm">Browse inference</Button>} />
            </Card>
            <Card size="sm">
              <EmptyState icon={SearchX} title="No matches for “quantum dental”" action={<Button size="sm">Clear filters</Button>} />
            </Card>
          </Stack>
        </Specimen>
        <Specimen name="PageLoading · URL content streaming in">
          <Card size="sm">
            <PageLoading />
          </Card>
        </Specimen>
        <Specimen name="Pop · hover preview">
          <Pop>
            <Between>
              <Identity name={c.name} hue={c.hue} sub={`${c.sector} · ${c.city}`} />
              <StageBadge stage={c.stage} />
            </Between>
            <Between>
              <Figure value={money(c.raised)} label="Raised" size="lead" />
              <Sparkline values={c.trend} width={96} height={30} />
            </Between>
            <Between>
              <Row gap={2}>
                <Delta value={c.growth} />
                <Text size="micro" tone="muted">headcount, 90d</Text>
              </Row>
              <AvatarStack people={c.investors} max={3} />
            </Between>
          </Pop>
        </Specimen>
      </Grid>
    </Group>
  );
}
