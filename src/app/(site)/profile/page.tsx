import { Eye, Pencil } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SavedLists } from "@/design/saved-lists";
import { SectionHead } from "@/design/ui-page";
import { SAMPLE_PROFILES } from "@/config";
import { Button, Page, Pill, Skeleton } from "@/design/ui";
import { getMockProfile, ME } from "../_profile/mock-profile";
import { McpAccess } from "../_profile/mcp-access";
import { ProfileBody, ProfileHead } from "../_profile/public-profile";

export const metadata: Metadata = { title: "Profile", description: "Your saved startups, investors and roles, and access to the Openround MCP server for your agent." };

/**
 * Your profile: the public half exactly as visitors see it (MOCK person, dev only: SAMPLE_PROFILES), then your saved
 * companies, investors and roles (real, from this browser's store in src/saved). MCP access (real: sign in, key,
 * calls left, billing) sits between them.
 */
export default async function ProfilePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = SAMPLE_PROFILES ? getMockProfile(ME) : null;
  if (SAMPLE_PROFILES && !me) notFound();
  return (
    <Page>
      {me && (
        <>
          <ProfileHead
            p={me}
            actions={
              <>
                <Pill tone="outline">Sample profile</Pill>
                <Button href={`/u/${me.handle}`} icon={Eye}>View public</Button>
                <Button variant="primary" icon={Pencil} disabled="Needs sign-in">Edit profile</Button>
              </>
            }
          />
          <ProfileBody p={me} />
        </>
      )}

      <SectionHead title="MCP access" />
      <Suspense fallback={<Skeleton width="lg" />}>
        <McpAccess searchParams={searchParams} />
      </Suspense>

      <SectionHead title="Saved" end={<Pill tone="ink" dot>On this device</Pill>} />
      <SavedLists />
    </Page>
  );
}
