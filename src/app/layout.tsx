import type { Metadata } from "next";
import { SITE_NAME, SITE_URL } from "@/config";
import { designFont } from "@/design/font";
import tokens from "@/design/tokens.module.css";
import "./globals.css";

const DESCRIPTION = "Open data on venture-backed startups: funding rounds, investors, founders and open roles, every fact sourced.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} · Startup tracker`, template: `%s · ${SITE_NAME}` },
  description: DESCRIPTION,
  openGraph: { type: "website", siteName: SITE_NAME, title: `${SITE_NAME} · Startup tracker`, description: DESCRIPTION, url: "/" },
  twitter: { card: "summary", title: `${SITE_NAME} · Startup tracker`, description: DESCRIPTION },
  alternates: { canonical: "./" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className={`${designFont.className} ${tokens.scope}`}>{children}</body>
    </html>
  );
}
