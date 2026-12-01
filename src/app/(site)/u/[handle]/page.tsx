import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GitPullRequest } from "lucide-react";
import { CONTRIB_PREVIEW, issueUrl, SAMPLE_PROFILES } from "@/config";
import { Card, CardHead, Crumbs, PageLoading } from "@/design/ui-page";
import { Button, Page, Pill, Row } from "@/design/ui";
import { getMockProfile, PROFILES } from "../../_profile/mock-profile";
import { ProfileBody, ProfileHead } from "../../_profile/public-profile";
import { realProfile } from "../../_profile/real-profile";

export function generateStaticParams() {
  return PROFILES.map((p) => ({ handle: p.handle }));
}

/** Real contributor first (public GitHub data + their board standing); the dev-only sample people after. */
async function resolve(handle: string) {
  const real = await realProfile(handle);
  if (real) return { kind: "real" as const, ...real };
  const mock = SAMPLE_PROFILES || CONTRIB_PREVIEW ? getMockProfile(handle) : null;
  return mock ? { kind: "mock" as const, info: mock } : null;
}

export async function generateMetadata({ params }: PageProps<"/u/[handle]">): Promise<Metadata> {
  const p = await resolve((await params).handle);
  return p ? { title: p.info.name, description: p.info.bio ?? undefined } : { title: "Not found" };
}

/** A contributor's public profile, as any visitor sees it. No sign-in: everything shown is public. */
export default function PublicProfilePage({ params }: PageProps<"/u/[handle]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/u/[handle]">["params"] }) {
  const p = await resolve((await params).handle);
  if (!p) notFound();
  return (
    <Page>
      <Crumbs items={[{ label: "Contributors", href: "/contribute" }, { label: p.info.name }]} />
      <ProfileHead p={p.info} actions={p.kind === "mock" ? <Pill tone="outline">Sample profile</Pill> : undefined} />
      <ProfileBody
        p={p.info}
        data={p.kind === "real" ? p.data : undefined}
        aside={
          <Card size="sm">
            <CardHead title="Climb the board" sub="Every confirmed fix counts" />
            <Row gap={2} wrap>
              <Button variant="primary" size="sm" href="/contribute" icon={GitPullRequest}>How to contribute</Button>
              <Button size="sm" href={issueUrl("new-startup.yml")}>Suggest a startup</Button>
            </Row>
          </Card>
        }
      />
    </Page>
  );
}
