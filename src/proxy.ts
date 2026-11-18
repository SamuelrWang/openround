import { NextResponse, type NextRequest } from "next/server";
import { getCategory, getInvestor, getPerson, getStartup, redirectFor } from "@/data";
import { getMockProfile } from "@/app/(site)/_profile/mock-profile";

/**
 * Unknown category, startup, investor, person and (mock) profile slugs get a real 404 status. Pages also call notFound(), but
 * with Cache Components the page shell has already streamed (status 200) by the time they run.
 */
export async function proxy(request: NextRequest) {
  const [, kind, slug] = request.nextUrl.pathname.split("/");
  if (kind === "s") {
    const to = await redirectFor(slug);
    if (to) return NextResponse.redirect(new URL(`/s/${to}`, request.url), 308);
  }
  const known = kind === "u" ? getMockProfile(slug) : kind === "c" ? await getCategory(slug) : kind === "s" ? await getStartup(slug) : kind === "people" ? await getPerson(slug) : await getInvestor(slug);
  if (!known) return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  return NextResponse.next();
}

export const config = { matcher: ["/c/:slug", "/s/:slug", "/investors/:slug", "/people/:slug", "/u/:slug"] };
