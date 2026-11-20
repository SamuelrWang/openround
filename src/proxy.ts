import { NextResponse, type NextRequest } from "next/server";
import { getCategory, getInvestor, getPerson, getStartup, redirectFor } from "@/data";
import { getMockProfile } from "@/app/(site)/_profile/mock-profile";
import { slugIndex } from "@/data/slugs";

const notFound = (request: NextRequest) => NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });

/**
 * Unknown category, startup, investor, person and (mock) profile slugs get a real 404 status. Pages also call notFound(), but
 * with Cache Components the page shell has already streamed (status 200) by the time they run.
 */
export async function proxy(request: NextRequest) {
  const [, kind, slug] = request.nextUrl.pathname.split("/");
  if (process.env.NODE_ENV === "production") {
    // Profiles are mock data until accounts exist: not served in production.
    if (kind === "profile" || kind === "u") return notFound(request);
    // The slug list, not the full data, so the proxy stays light. Missing list: let the page decide.
    const idx = slugIndex();
    if (!idx) return NextResponse.next();
    const to = kind === "s" ? idx.redirects[slug] : undefined;
    if (to) return NextResponse.redirect(new URL(`/s/${to}`, request.url), 308);
    return idx.sets[kind as "c" | "s" | "investors" | "people"]?.has(slug) ? NextResponse.next() : notFound(request);
  }
  if (kind === "profile") return NextResponse.next();
  if (kind === "s") {
    const to = await redirectFor(slug);
    if (to) return NextResponse.redirect(new URL(`/s/${to}`, request.url), 308);
  }
  const known = kind === "u" ? getMockProfile(slug) : kind === "c" ? await getCategory(slug) : kind === "s" ? await getStartup(slug) : kind === "people" ? await getPerson(slug) : await getInvestor(slug);
  if (!known) return notFound(request);
  return NextResponse.next();
}

export const config = { matcher: ["/c/:slug", "/s/:slug", "/investors/:slug", "/people/:slug", "/u/:slug", "/profile"] };
