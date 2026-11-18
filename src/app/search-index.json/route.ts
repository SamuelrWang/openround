import { searchIndex } from "@/data";

/** The search box's index, built from data/ by the same loader as the pages: prerendered at build, fresh per request in dev. */
export async function GET() {
  return Response.json(await searchIndex());
}
