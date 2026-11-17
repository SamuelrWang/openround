import { NextResponse, type NextRequest } from "next/server";
import { getCategory, getStartup } from "@/data";

/**
 * Unknown category and startup slugs get a real 404 status. Pages also call notFound(), but with
 * Cache Components the page shell has already streamed (status 200) by the time they run.
 */
export function proxy(request: NextRequest) {
  const [, kind, slug] = request.nextUrl.pathname.split("/");
  const known = kind === "c" ? getCategory(slug) : getStartup(slug);
  if (!known) return NextResponse.rewrite(new URL("/_not-found", request.url), { status: 404 });
  return NextResponse.next();
}

export const config = { matcher: ["/c/:slug", "/s/:slug"] };
