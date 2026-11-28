import { Eye, Pencil } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SITE_NAME } from "@/config";
import { SavedLists } from "@/design/saved-lists";
import { SectionHead } from "@/design/ui-page";
import { Button, Page, Pill } from "@/design/ui";
import { getMockProfile, ME } from "../_profile/mock-profile";
import { ProfileBody, ProfileHead } from "../_profile/public-profile";

export const metadata: Metadata = { title: `Profile · ${SITE_NAME}` };

/**
 * Your profile: the public half exactly as visitors see it (MOCK person: no auth yet), then your saved
 * companies, investors and roles (real, from this browser's store in src/saved).
 */
export default async function ProfilePage() {
  const me = getMockProfile(ME);
  if (!me) notFound();
  return (
    <Page>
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

      <SectionHead title="Saved" end={<Pill tone="ink" dot>On this device</Pill>} />
      <SavedLists />
    </Page>
  );
}
