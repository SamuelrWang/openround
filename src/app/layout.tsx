import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Beacon } from "@/analytics/beacon";
import { SITE_NAME, SITE_URL } from "@/config";
import { designFont } from "@/design/font";
import tokens from "@/design/tokens.module.css";
import "./globals.css";

const DESCRIPTION = "Open data on venture-backed startups: funding rounds, investors, founders and open roles, every fact sourced.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} · Startup tracker`, template: `%s · ${SITE_NAME}` },
  description: DESCRIPTION,
  // Title, description and image come from each page (Next fills og: and twitter: from the page's own metadata
  // and its opengraph-image); "./" resolves to the page's own URL.
  openGraph: { type: "website", siteName: SITE_NAME, url: "./" },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "./" },
};

/** The page colour, so mobile browser chrome and the sticky nav read as one surface. */
export const viewport: Viewport = { themeColor: "#eaeae4" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className={`${designFont.className} ${tokens.scope}`}>
        {children}
        {/* Reads the pathname, which suspends while prerendering pages with unknown params. */}
        <Suspense fallback={null}>
          <Beacon />
        </Suspense>
      </body>
    </html>
  );
}
