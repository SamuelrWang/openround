import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/paywall/server";

export async function GET(req: NextRequest) {
  const res = NextResponse.redirect(new URL("/profile", req.url));
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
