import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  turbopack: { root: __dirname },
  partialPrefetching: true,
  // Servers render on-demand pages and route handlers from the data snapshot and the shots manifest; neither is
  // imported, so file tracing must be told to ship them.
  outputFileTracingIncludes: { "/**": ["./.data/store.json", "./.data/slugs.json", "./public/shots/index.json"] },
};

export default nextConfig;
