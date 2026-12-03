import { NextResponse, type NextRequest } from "next/server";

/** Old link: billing lives on our own page now. */
export function GET(req: NextRequest) {
  return NextResponse.redirect(new URL("/billing", req.url));
}
