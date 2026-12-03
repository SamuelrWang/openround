import { connection } from "next/server";
import { getStartup, getStartups } from "@/data";
import { roleRows } from "@/data/rows";

/** Built with the dossiers they belong to: tracked startups that list roles. */
export async function generateStaticParams() {
  return (await getStartups()).filter((s) => s.tier === "tracked" && s.roles.length).map((s) => ({ startup: s.slug }));
}

/** Every open role of a startup, loaded by its dossier's RoleTracker only once a search, filter or later page needs it. */
export async function GET(_: Request, { params }: { params: Promise<{ startup: string }> }) {
  if (process.env.NODE_ENV === "development") await connection();
  const s = await getStartup((await params).startup);
  if (!s) return Response.json({ error: "Unknown startup" }, { status: 404 });
  return Response.json(roleRows(s));
}
