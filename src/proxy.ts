import { NextResponse, type NextRequest } from "next/server";
import { CONTRIB_PREVIEW, SAMPLE_PROFILES } from "@/config";
import { DEMO_LOGINS } from "@/data/contributors-demo";
import { slugIndex } from "@/data/slugs";

const notFound = (request: NextRequest) => NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });

/**
 * Production: unknown category, startup, investor and person slugs get a real 404 status (pages also call
 * notFound(), but with Cache Components their shell has already streamed with status 200), old startup slugs
 * redirect, and mock profiles are not served (real contributors' /u pages are). It reads only the small slug list (.data/slugs.json from
 * npm run data:snapshot), never the data loader: importing that would bundle all of data/ into the proxy
 * (Vercel caps a function at 250 MB). Dev: everything passes through and pages render their own not-found.
 */
export function proxy(request: NextRequest) {
  if (process.env.NODE_ENV !== "production") return NextResponse.next();
  const [, kind, slug] = request.nextUrl.pathname.split("/");
  // The sample people are dev-only; a real contributor's /u/<login> is public (it 404s itself if unknown). /profile is live.
  if (!SAMPLE_PROFILES && kind === "u" && !CONTRIB_PREVIEW && DEMO_LOGINS.has(slug)) return notFound(request);
  if (kind === "profile") return NextResponse.next();
  if (kind === "u") return NextResponse.next();
  const idx = slugIndex();
  if (!idx) return NextResponse.next();
  const to = kind === "s" ? idx.redirects[slug] : undefined;
  if (to) return NextResponse.redirect(new URL(`/s/${to}${request.nextUrl.search}`, request.url), 308);
  return idx.sets[kind as "c" | "s" | "investors" | "people"]?.has(slug) ? NextResponse.next() : notFound(request);
}

export const config = { matcher: ["/c/:slug", "/s/:slug", "/investors/:slug", "/people/:slug", "/u/:slug", "/profile"] };
