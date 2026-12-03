import { connection } from "next/server";
import { searchIndex } from "@/data";
import { encodeIndex } from "@/design/search-index";

/** The search box's people (over half the index): loaded only once a query leaves room for them. Prerendered at build, fresh per request in dev. */
export async function GET() {
  if (process.env.NODE_ENV === "development") await connection();
  return Response.json(encodeIndex(await searchIndex("people")));
}
