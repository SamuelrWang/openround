import { NextResponse, type NextRequest } from "next/server";
import { CONTRIB_PREVIEW, LITE, REPO_PUBLIC, SAMPLE_PROFILES } from "@/config";
import { DEMO_LOGINS } from "@/data/contributors-demo";
import { slugIndex } from "@/data/slugs";
import { statsKeyOk } from "@/analytics/key";

const notFound = (request: NextRequest) => NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
/** A bare 404 for machine endpoints (API routes, OAuth, discovery documents): no page to render. */
const gone = () => new NextResponse(null, { status: 404 });

/** Pages of the full site that the lite site does not serve (accounts, MCP access, billing, OAuth consent). */
const LITE_PAGES = /^\/(profile|connect|billing|oauth\/authorize)(\/|$)/;
/** Endpoints of the full site that the lite site does not serve. /api/mcp stays: lite serves it free, without keys. */
const LITE_ENDPOINTS = /^\/(api\/(auth|billing|account|saved)|oauth\/|\.well-known\/oauth-)/;
const SLUG_KINDS = new Set(["c", "s", "investors", "people", "u"]);

/**
 * Everywhere (dev and production): /stats answers 404 unless ?key= matches STATS_KEY (a page's own notFound()
 * streams with status 200 under Cache Components), and the lite site (SITE_MODE in src/config.ts) answers 404 for
 * the full site's account, OAuth and billing pages and endpoints (the MCP server stays, free). Contributor pages (/u) are GitHub profiles
 * and board standings, so they answer 404 while the repo is private.
 *
 * Production: unknown category, startup, investor and person slugs get a real 404 status (pages also call
 * notFound(), but with Cache Components their shell has already streamed with status 200), old startup slugs
 * redirect, and mock profiles are not served (real contributors' /u pages are). It reads only the small slug list (.data/slugs.json from
 * npm run data:snapshot), never the data loader: importing that would bundle all of data/ into the proxy
 * (Vercel caps a function at 250 MB). Dev: slug pages pass through and render their own not-found.
 */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === "/stats") return statsKeyOk(request.nextUrl.searchParams.get("key")) ? NextResponse.next() : notFound(request);
  if (LITE && LITE_PAGES.test(path)) return notFound(request);
  if (LITE && LITE_ENDPOINTS.test(path)) return gone();
  const [, kind, slug] = path.split("/");
  if (!REPO_PUBLIC && kind === "u") return notFound(request);
  // /profile and the lite-only paths of the matcher end here in the full site.
  if (!SLUG_KINDS.has(kind) || process.env.NODE_ENV !== "production") return NextResponse.next();
  // The sample people are dev-only; a real contributor's /u/<login> is public (it 404s itself if unknown).
  if (!SAMPLE_PROFILES && kind === "u" && !CONTRIB_PREVIEW && DEMO_LOGINS.has(slug)) return notFound(request);
  if (kind === "u") return NextResponse.next();
  const idx = slugIndex();
  if (!idx) return NextResponse.next();
  const to = kind === "s" ? idx.redirects[slug] : undefined;
  if (to) return NextResponse.redirect(new URL(`/s/${to}${request.nextUrl.search}`, request.url), 308);
  return idx.sets[kind as "c" | "s" | "investors" | "people"]?.has(slug) ? NextResponse.next() : notFound(request);
}

export const config = {
  matcher: [
    "/c/:slug",
    "/s/:slug",
    "/investors/:slug",
    "/people/:slug",
    "/u/:slug",
    "/stats",
    // Lite only; the full site passes these through.
    "/profile/:path*",
    "/connect/:path*",
    "/billing/:path*",
    "/oauth/:path*",
    "/.well-known/:path*",
    "/api/auth/:path*",
    "/api/billing/:path*",
    "/api/account/:path*",
    "/api/saved/:path*",
  ],
};
