import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SITE_NAME } from "@/config";
import { Card, CardHead, Crumbs, PageLoading } from "@/design/ui-page";
import { Button, Page, Pill, Row } from "@/design/ui";
import { getMockProfile, PROFILES } from "../../_profile/mock-profile";
import { ProfileBody, ProfileHead } from "../../_profile/public-profile";

export function generateStaticParams() {
  return PROFILES.map((p) => ({ handle: p.handle }));
}

export async function generateMetadata({ params }: PageProps<"/u/[handle]">): Promise<Metadata> {
  const p = getMockProfile((await params).handle);
  return p ? { title: `${p.name} · ${SITE_NAME}`, description: p.bio } : { title: "Not found" };
}

/** A contributor's public profile, as any visitor sees it. MOCK people from ../../_profile/mock-profile.ts. */
export default function PublicProfilePage({ params }: PageProps<"/u/[handle]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/u/[handle]">["params"] }) {
  const p = getMockProfile((await params).handle);
  if (!p) notFound();
  return (
    <Page>
      <Crumbs items={[{ label: "Contributors", href: "/contribute" }, { label: p.name }]} />
      <ProfileHead p={p} actions={<Pill tone="outline">Sample profile</Pill>} />
      <ProfileBody
        p={p}
        aside={
          <Card size="sm">
            <CardHead title="Get your own" sub="Edits count once you sign in" />
            <Row gap={2} wrap>
              <Button variant="primary" size="sm" disabled="Sign-in not built yet">Continue with Google</Button>
              <Button size="sm" disabled="Sign-in not built yet">GitHub</Button>
            </Row>
          </Card>
        }
      />
    </Page>
  );
}
