"use client";

import { useState, type ReactNode } from "react";

/** Logo's image: `fallback` (the monogram) when the file fails to load. */
export function LogoImage({ src, className, fallback }: { src: string; className: string; fallback: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) return fallback;
  return (
    <span className={className} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element -- small static files from public/logos, or a GitHub avatar */}
      <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(src)} />
    </span>
  );
}
