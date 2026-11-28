import type { Metadata } from "next";
import { SITE_NAME } from "@/config";
import { designFont } from "@/design/font";
import tokens from "@/design/tokens.module.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${SITE_NAME} · Startup tracker`, template: `%s · ${SITE_NAME}` },
  description: "Startups across inference, compute, neurotech and more.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className={`${designFont.className} ${tokens.scope}`}>{children}</body>
    </html>
  );
}
