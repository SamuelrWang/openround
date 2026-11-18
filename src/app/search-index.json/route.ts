import { connection } from "next/server";
import { searchIndex } from "@/data";
import { encodeIndex } from "@/design/search-index";

/**
 * The search box's index, built from data/ by the same loader as the pages: prerendered at build, fresh
 * per request in dev. Compact rows (no repeated keys; discovered startups carry only name and one-liner)
 * keep it small, and the server compresses it.
 */
export async function GET() {
  // In dev, answer per request so data/ edits show up; the build still prerenders it.
  if (process.env.NODE_ENV === "development") await connection();
  return Response.json(encodeIndex(await searchIndex()));
}
