import { connection } from "next/server";
import { getCategories, getCategory } from "@/data";
import { categoryRows } from "@/data/rows";

export async function generateStaticParams() {
  return (await getCategories()).map((c) => ({ category: c.slug }));
}

/** Every active startup row of a category, loaded by CategoryExplorer only once a search, filter, sort or later page needs it. */
export async function GET(_: Request, { params }: { params: Promise<{ category: string }> }) {
  if (process.env.NODE_ENV === "development") await connection();
  const { category } = await params;
  if (!(await getCategory(category))) return Response.json({ error: "Unknown category" }, { status: 404 });
  return Response.json(await categoryRows(category));
}
