import { notFound } from "next/navigation";
import { getStore } from "@/data";
import { SHEETS } from "@/data/schema";
import { toCsv, toTables } from "@/data/tables";

export function generateStaticParams() {
  return SHEETS.map((s) => ({ table: `${s.name.toLowerCase()}.csv` }));
}

/** One table of the export as CSV, e.g. /data/csv/rounds.csv. */
export async function GET(_req: Request, { params }: RouteContext<"/data/csv/[table]">) {
  const { table } = await params;
  const def = SHEETS.find((s) => `${s.name.toLowerCase()}.csv` === table);
  if (!def) notFound();
  const t = toTables(await getStore());
  return new Response(toCsv(t[def.name], def.cols.map((c) => c.key)), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${table}"` } });
}
