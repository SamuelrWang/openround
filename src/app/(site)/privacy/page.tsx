import type { Metadata } from "next";
import { CONTACT_EMAIL, LEGAL_UPDATED, OPERATOR, SITE_NAME } from "@/config";
import { day } from "@/design/dates";
import { Card, CardHead, Facts, PageHead } from "@/design/ui-page";
import { Page, Prose, Split, Stack } from "@/design/ui";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Openround keeps when you browse, sign in or subscribe, who processes it, and how people in the data can have their page corrected or removed.",
};

/** Written from what the code does (src/paywall, src/saved, src/proxy.ts); change it when they change. */
const SECTIONS: { title: string; paragraphs: string[] }[] = [
  {
    title: "Browsing",
    paragraphs: [
      "Every page can be read without an account. The site sets no analytics, advertising or tracking cookies.",
      "Like any website, our host receives your IP address, your browser's name and the pages you request, and keeps them in server logs for security and operations. The MCP server counts requests per IP address in memory to slow down abuse; those counts are not stored.",
    ],
  },
  {
    title: "Saved lists",
    paragraphs: ["Startups, investors and roles you save are kept in your browser's local storage on this device. They are never sent to us, and clearing your browser data deletes them."],
  },
  {
    title: "Accounts",
    paragraphs: [
      "You need an account only to use the MCP server. You sign in with GitHub or Google, and we keep your account id and email address.",
      "API keys are stored only as one-way hashes, with a short prefix so you can tell them apart. We also keep how many MCP calls your account makes (to apply the free allowance), when each key was last used, and the apps you connected by signing in.",
      "A signed cookie keeps you signed in for 30 days. Two short-lived cookies carry the sign-in itself.",
    ],
  },
  {
    title: "Payments",
    paragraphs: ["Pro is billed through Stripe, which collects and keeps your payment details. We keep only your Stripe customer id, your subscription's status and the end of the current billing period."],
  },
  {
    title: "Who processes data",
    paragraphs: ["Vercel hosts the site. Supabase holds accounts, keys and usage counts. Stripe handles payments. GitHub or Google signs you in, whichever you choose. We don't sell personal data or use it for advertising."],
  },
  {
    title: "People in the data",
    paragraphs: [
      "Openround lists founders, investors and operators. For people it records public professional facts only, such as roles, companies and funding rounds, each linked to its source. It never records personal contact details, home addresses, family or photos.",
      "Anyone can ask for their page to be corrected or removed with Request removal on that page. Maintainers act on verified requests: the person's file is deleted and their links are dropped from other pages, and funding rounds keep only the investing organisation. Copies that others made under the open licence are outside our control.",
    ],
  },
  {
    title: "Your choices",
    paragraphs: [`Sign out and disconnect apps from your profile at any time.${CONTACT_EMAIL ? ` To delete your account and everything kept with it, email ${CONTACT_EMAIL}.` : ""}`],
  },
  {
    title: "Changes",
    paragraphs: [`This page and its date change when what we keep changes.${OPERATOR ? ` ${SITE_NAME} is run by ${OPERATOR}.` : ""}${CONTACT_EMAIL ? ` Questions: ${CONTACT_EMAIL}.` : ""}`],
  },
];

export default function PrivacyPage() {
  return (
    <Page>
      <PageHead title="Privacy" sub={`Updated ${day(LEGAL_UPDATED)}`} />
      <Split asideFirst>
        <Stack gap={4}>
          {SECTIONS.map((s) => (
            <Card key={s.title}>
              <CardHead title={s.title} />
              <Prose paragraphs={s.paragraphs} />
            </Card>
          ))}
        </Stack>
        <Card size="sm">
          <CardHead title="In short" />
          <Facts
            items={[
              { label: "Browsing", value: "No account, no tracking cookies", long: true },
              { label: "Saved lists", value: "Stay in your browser", long: true },
              { label: "Accounts", value: "Your email, for MCP access", long: true },
              { label: "Payments", value: "Through Stripe; we never see your card", long: true },
              { label: "People", value: "Public professional facts, each sourced; removal on request", long: true },
            ]}
          />
        </Card>
      </Split>
    </Page>
  );
}
