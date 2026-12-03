import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  turbopack: { root: __dirname },
  partialPrefetching: true,
  // MCP OAuth consent: never framed (clickjacking would let a page trick a signed-in user into Allow).
  async headers() {
    return [{ source: "/oauth/:path*", headers: [{ key: "X-Frame-Options", value: "DENY" }, { key: "Content-Security-Policy", value: "frame-ancestors 'none'" }] }];
  },
  // Servers render on-demand pages and route handlers from the data snapshot and the shots manifest; neither is
  // imported, so file tracing must be told to ship them.
  outputFileTracingIncludes: { "/**": ["./.data/store.json", "./.data/slugs.json", "./.data/history.json", "./public/shots/index.json"] },
  // The loader reads data/ and public/ by computed paths, so the tracer would ship all of both (~500 MB) in every
  // function; servers never need them (they read the snapshot; the CDN serves public/).
  outputFileTracingExcludes: { "/**": ["./data/**", "./public/logos/**", "./public/shots/*.webp", "./public/data/**", "./scripts/**", "./docs/**"] },
};

export default nextConfig;
