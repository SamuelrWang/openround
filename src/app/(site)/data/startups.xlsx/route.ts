import { dataDate, getStore } from "@/data";
import { toTables } from "@/data/tables";
import { workbookBuffer } from "@/data/workbook";

/** The workbook export, built from data/ at build time (and per request in dev). */
export async function GET() {
  const body = await workbookBuffer(toTables(await getStore()), await dataDate());
  return new Response(new Uint8Array(body), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="startups.xlsx"' } });
}
