"use client";

import { TriangleAlert } from "lucide-react";
import { Button, EmptyState, Page } from "@/design/ui";

/** A page failed to render: say so and offer a retry, inside the normal site frame. */
export default function SiteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Page>
      <EmptyState icon={TriangleAlert} title="Something went wrong" sub="This page failed to load." action={<Button variant="primary" onClick={reset}>Try again</Button>} />
    </Page>
  );
}
