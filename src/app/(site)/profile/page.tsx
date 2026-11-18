import { Eye, Pencil } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SITE_NAME } from "@/config";
import { RoleItem } from "@/design/role-tracker";
import { day, EntityList, month } from "@/design/ui-blocks";
import { Card, CardHead, List, SectionHead } from "@/design/ui-page";
import { Button, Grid, Page, Pill, StageBadge, Text } from "@/design/ui";
import { getMockProfile, ME, mockSaved } from "../_profile/mock-profile";
import { ProfileBody, ProfileHead } from "../_profile/public-profile";

export const metadata: Metadata = { title: `Profile · ${SITE_NAME}` };

/** Your profile: the public half exactly as visitors see it, then what only you see. MOCK: no auth yet. */
export default async function ProfilePage() {
  const me = getMockProfile(ME);
  if (!me) notFound();
  const saved = await mockSaved();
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

      <SectionHead title="Saved" end={<Pill tone="ink" dot>Only visible to you</Pill>} />
      <Grid min="lg">
        <Card>
          <CardHead title="Companies" sub={`${saved.companies.length} saved`} />
          <EntityList
            items={saved.companies.map(({ startup: s, saved: on }) => ({
              name: s.name,
              href: `/s/${s.slug}`,
              hue: s.hue,
              logo: s.logo,
              sub: s.oneLiner,
              end: (
                <>
                  <StageBadge stage={s.stage} />
                  <Text size="micro" tone="faint">{day(on)}</Text>
                </>
              ),
            }))}
          />
        </Card>
        <Card>
          <CardHead title="Roles" sub={`${saved.roles.length} saved`} />
          <List>
            {saved.roles.map(({ startup: s, role: r }) => (
              <RoleItem key={r.url} title={r.title} team={r.team.replace(/ Department$/, "")} location={r.location} remote={r.remote} url={r.url} seen={month(r.firstSeen)} company={{ name: s.name, hue: s.hue, logo: s.logo }} />
            ))}
          </List>
        </Card>
      </Grid>
    </Page>
  );
}
