import { connection } from "next/server";
import { firmRows } from "@/data/directory";

/** Every /investors row, loaded by InvestorExplorer only once a search, filter, sort or later page needs it. Prerendered at build, fresh per request in dev. */
export async function GET() {
  if (process.env.NODE_ENV === "development") await connection();
  return Response.json(await firmRows());
}
