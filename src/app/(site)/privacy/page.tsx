import type { Metadata } from "next";
import { CONTACT_EMAIL, LEGAL_UPDATED, LITE, OPERATOR, REPO_PUBLIC, SITE_NAME } from "@/config";
import { day } from "@/design/dates";
import { Card, CardHead, Facts, PageHead } from "@/design/ui-page";
import { Page, Prose, Split, Stack } from "@/design/ui";

export const metadata: Metadata = {
  title: "Privacy",
  description: LITE
    ? "What Openround keeps when you browse, who processes it, and how people in the data can have their page corrected or removed."
    : "What Openround keeps when you browse, sign in or subscribe, who processes it, and how people in the data can have their page corrected or removed.",
};

/**
 * Written from what the code does (src/analytics, src/paywall, src/saved, src/proxy.ts); change it when they change.
 * `full`: only on the full site (SITE_MODE in src/config.ts), which has accounts, saved lists, MCP and billing.
 */
const SECTIONS: { title: string; paragraphs: string[]; full?: true }[] = [
  {
    title: "Browsing",
    paragraphs: [
      LITE
        ? "Every page can be read without an account."
        : "Every page can be read without an account. The site sets no analytics, advertising or tracking cookies.",
      "To learn how many people visit, how long they stay and which pages they move between, we record visits ourselves: the page and time, the site that linked you, any campaign tags in that link, a rough screen size (phone, tablet or desktop), your country, and a random id for this visit that stays in your browser tab until you close it. We never store your IP address or browser details, only a one-way code made from them that changes every day, and we don't use it to follow you between days. A tab left open overnight stays one visit. We don't share any of it; Vercel and Supabase only host it for us. These records have no set deletion date. Browsers that send Do Not Track or Global Privacy Control are not counted.",
      `Like any website, our host receives your IP address, your browser's name and the pages you request, and keeps them in server logs for security and operations. ${LITE ? "The visit counter" : "The visit counter and the MCP server"} also ${LITE ? "keeps" : "keep"} IP addresses in memory to slow down abuse; those are never stored.`,
    ],
  },
  {
    full: true,
    title: "Saved lists",
    paragraphs: ["Startups, investors and roles you save are kept in your browser's local storage on this device. They are never sent to us, and clearing your browser data deletes them."],
  },
  {
    full: true,
    title: "Accounts",
    paragraphs: [
      "You need an account only to use the MCP server. You sign in with GitHub or Google, and we keep your account id and email address.",
      "API keys are stored only as one-way hashes, with a short prefix so you can tell them apart. We also keep how many MCP calls your account makes (to apply the free allowance), when each key was last used, and the apps you connected by signing in.",
      "A signed cookie keeps you signed in for 30 days. Two short-lived cookies carry the sign-in itself.",
    ],
  },
  {
    full: true,
    title: "Payments",
    paragraphs: ["Pro is billed through Stripe, which collects and keeps your payment details. We keep only your Stripe customer id, your subscription's status and the end of the current billing period."],
  },
  {
    title: "Emails you send",
    paragraphs: [
      REPO_PUBLIC
        ? "Removal requests open in your own mail app, so they stay private. When you send one, we get your address and what you wrote, and use them to check the request and reply."
        : "Suggestions, corrections and removal requests open in your own mail app. When you send one, we get your address and what you wrote, and use them to check the request and reply. We may publish the facts and source links you send, never your name or address as the sender.",
    ],
  },
  {
    title: "Who processes data",
    paragraphs: [
      LITE
        ? "Vercel hosts the site. Supabase holds the visit records. We don't sell personal data or use it for advertising."
        : "Vercel hosts the site. Supabase holds accounts, keys, usage counts and visit records. Stripe handles payments. GitHub or Google signs you in, whichever you choose. We don't sell personal data or use it for advertising.",
    ],
  },
  {
    title: "People in the data",
    paragraphs: [
      "Openround lists founders, investors and operators. For people it records public professional facts only, such as roles, companies and funding rounds, each taken from a public source. It never records personal contact details, home addresses, family or photos.",
      `Anyone can ask for their page to be corrected or removed with Request removal on that page. We act on verified requests: the person's file is deleted and their links are dropped from other pages, and funding rounds keep only the investing organisation. Copies that others made under the open licence are outside our control${REPO_PUBLIC ? ", and removed data can remain in the public repository's git history" : ""}.`,
    ],
  },
  {
    full: true,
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
          {SECTIONS.filter((s) => !LITE || !s.full).map((s) => (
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
              { label: "Browsing", value: LITE ? "No account; we count visits ourselves, never your IP" : "No account, no tracking cookies; we count visits ourselves, never your IP", long: true },
              ...(LITE
                ? []
                : [
                    { label: "Saved lists", value: "Stay in your browser", long: true },
                    { label: "Accounts", value: "Your email, for MCP access", long: true },
                    { label: "Payments", value: "Through Stripe; we never see your card", long: true },
                  ]),
              { label: "Emails", value: REPO_PUBLIC ? "Removal requests only; used to check and reply" : "Used to check your request and reply", long: true },
              { label: "People", value: "Public professional facts, each sourced; removal on request", long: true },
            ]}
          />
        </Card>
      </Split>
    </Page>
  );
}
