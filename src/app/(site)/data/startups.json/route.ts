import { dataDate, getStore } from "@/data";

/** Everything, nested as in the YAML. CC BY 4.0. */
export async function GET() {
  const store = await getStore();
  return Response.json({ generated: await dataDate(), license: "CC-BY-4.0", ...store }, { headers: { "Content-Disposition": 'attachment; filename="startups.json"' } });
}
