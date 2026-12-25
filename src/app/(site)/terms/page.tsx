import type { Metadata } from "next";
import { CONTACT_EMAIL, GOVERNING_LAW, LEGAL_UPDATED, LITE, OPERATOR, REPO_PUBLIC, SITE_NAME } from "@/config";
import { FREE_LABEL, PRICE_LABEL } from "@/paywall/server";
import { day } from "@/design/dates";
import { Card, CardHead, Facts, PageHead } from "@/design/ui-page";
import { Page, Prose, Split, Stack } from "@/design/ui";

export const metadata: Metadata = {
  title: "Terms",
  description: LITE ? "Openround's data is open under CC BY 4.0. The terms for using it and the site." : "Openround's data is open under CC BY 4.0. The terms for using it, the MCP server and a Pro subscription.",
};

/** The site and, on the full site (SITE_MODE in src/config.ts), the MCP server. */
const SERVICE = LITE ? "the site and the data" : "the site, the data and the MCP server";

/** `full`: only on the full site, which has accounts, the MCP server and Pro. */
const SECTIONS: { title: string; paragraphs: string[]; full?: true }[] = [
  {
    title: "Using the data",
    paragraphs: [
      `The data is open under Creative Commons Attribution 4.0 (CC BY 4.0): copy, adapt and use it for any purpose, including commercially, as long as you credit Openround.${REPO_PUBLIC ? " The code is MIT licensed." : ""}`,
      `Company and investor names, logos and homepage screenshots belong to their owners and are not covered by ${REPO_PUBLIC ? "either" : "that"} licence.`,
    ],
  },
  {
    title: "Accuracy",
    paragraphs: [`Every fact comes from a public source, but sources can be wrong or out of date, and so can we. ${SERVICE[0].toUpperCase()}${SERVICE.slice(1)} are provided as is, without warranties of any kind. Nothing here is investment, legal or tax advice.`],
  },
  {
    full: true,
    title: "Accounts and the MCP server",
    paragraphs: [`Pages and downloads need no account. The MCP server does: free accounts get ${FREE_LABEL}, and Pro is unlimited for ${PRICE_LABEL}. Keep your keys private. We may limit or suspend keys and accounts that abuse the service or try to get around its limits.`],
  },
  {
    full: true,
    title: "Subscriptions",
    paragraphs: ["Pro renews every month through Stripe until you cancel. Cancel any time from your profile; Pro stays on until the end of the period you paid for."],
  },
  {
    title: "Contributing",
    paragraphs: [
      REPO_PUBLIC
        ? "Edits you suggest through GitHub are published under the same licences (data CC BY 4.0, code MIT) and credited to your GitHub account. Contributions must be accurate and sourced."
        : "Corrections and additions you send by email are published under the data's licence (CC BY 4.0), without your name or address. Contributions must be accurate and sourced.",
    ],
  },
  {
    title: "Liability",
    paragraphs: [`To the extent the law allows, ${SITE_NAME} is not liable for any loss that comes from using ${SERVICE}.${GOVERNING_LAW ? ` These terms are governed by the laws of ${GOVERNING_LAW}.` : ""}`],
  },
  {
    title: "Changes",
    paragraphs: [`These terms may change; the date above is the current version, and using the site after a change means you accept it.${OPERATOR ? ` ${SITE_NAME} is run by ${OPERATOR}.` : ""}${CONTACT_EMAIL ? ` Questions: ${CONTACT_EMAIL}.` : ""}`],
  },
];

export default function TermsPage() {
  return (
    <Page>
      <PageHead title="Terms" sub={`Updated ${day(LEGAL_UPDATED)}`} />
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
              { label: "Data", value: "CC BY 4.0: use it, credit Openround", long: true },
              ...(REPO_PUBLIC ? [{ label: "Code", value: "MIT", long: true }] : []),
              { label: "Logos", value: "Their owners', not licensed", long: true },
              ...(LITE ? [] : [{ label: "MCP server", value: `Free daily allowance, or ${PRICE_LABEL} for unlimited`, long: true }]),
              { label: "Accuracy", value: "Sourced, but no warranty", long: true },
            ]}
          />
        </Card>
      </Split>
    </Page>
  );
}
