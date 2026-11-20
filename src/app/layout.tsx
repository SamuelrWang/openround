import type { Metadata } from "next";
import { designFont } from "@/design/font";
import tokens from "@/design/tokens.module.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Openround · Startup tracker",
  description: "Startups across inference, compute, neurotech and more.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className={`${designFont.className} ${tokens.scope}`}>{children}</body>
    </html>
  );
}
