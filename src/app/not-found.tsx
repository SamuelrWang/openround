import { SearchX } from "lucide-react";
import type { Metadata } from "next";
import { Button, EmptyState, Page } from "@/design/ui";
import { SiteFooter, SiteNav } from "./(site)/_nav";

export const metadata: Metadata = { title: "Not found", robots: { index: false } };

/** 404 for unknown pages and slugs (src/proxy.ts rewrites unknown slugs here in production). */
export default function NotFound() {
  return (
    <>
      <SiteNav />
      <Page>
        <EmptyState as="h1" icon={SearchX} title="Page not found" sub="It may have moved or been renamed." action={<Button variant="primary" href="/">Search Openround</Button>} />
      </Page>
      <SiteFooter />
    </>
  );
}
