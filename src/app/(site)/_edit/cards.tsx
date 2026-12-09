import { FileCode, Flag } from "lucide-react";
import type { ReactNode } from "react";
import { editUrl, issueUrl } from "@/config";
import { kindLabel, needsInfo, type Investor, type Source, type Startup } from "@/data";
import { day, SourceList } from "@/design/ui-blocks";
import { plural } from "./format";
import { Card, CardHead, List, ListRow } from "@/design/ui-page";
import { Button, Identity, NeedsInfo, Row, StageBadge } from "@/design/ui";

/** Sources of a data file, with links to edit it or report an issue on its page. `extra` adds buttons. */
export function SourcesCard({ file, sources, title, page, extra }: { file: string; sources: Source[]; title: string; page: string; extra?: ReactNode }) {
  return (
    <Card size="sm">
      <CardHead title="Sources" sub={`${sources.length} ${plural(sources.length, "source")}`} />
      <SourceList items={sources.map((x) => ({ title: x.title, url: x.url, meta: [x.publisher, x.published ? day(x.published) : null, `retrieved ${day(x.retrieved)}`].filter(Boolean).join(" · ") }))} />
      <Row gap={2} wrap>
        <Button href={editUrl(file)} size="sm" icon={FileCode}>Edit the file</Button>
        <Button href={issueUrl("correction.yml", { title: `Correction: ${title}`, page })} size="sm" variant="ghost" icon={Flag}>Report an issue</Button>
        {extra}
      </Row>
    </Card>
  );
}

/** Nearby startups: stage when tracked, the needs-info marker when discovered. */
export function RelatedCard({ items }: { items: Startup[] }) {
  if (!items.length) return null;
  return (
    <Card size="sm">
      <CardHead title="Related" />
      <List>
        {items.map((r) => (
          <ListRow key={r.slug} tight href={`/s/${r.slug}`} end={r.tier === "tracked" ? <StageBadge stage={r.stage} /> : <NeedsInfo show={needsInfo(r)} />}>
            <Identity name={r.name} hue={r.hue} logo={r.logo} sub={r.oneLiner} size="sm" />
          </ListRow>
        ))}
      </List>
    </Card>
  );
}

/** EntityList items for co-investors; `end` renders the shared-round count. */
export const coinvestorItems = (list: { investor: Investor; count: number }[], end: (count: number) => ReactNode) =>
  list.map((c) => ({ name: c.investor.name, href: c.investor.href, hue: c.investor.hue, logo: c.investor.logo, face: c.investor.type === "person", sub: kindLabel(c.investor.type) || undefined, end: end(c.count) }));
