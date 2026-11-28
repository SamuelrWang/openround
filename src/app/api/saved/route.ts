import { resolveSaved } from "@/saved/resolve";
import { LOOKUP_MAX, type SavedKind } from "@/saved/types";

const KINDS = new Set<SavedKind>(["startup", "investor", "role"]);

/**
 * Saved items → current data, for the profile. POST so the list (role URLs included) stays out of URLs and
 * logs. Reads the same snapshot as the pages; keeps nothing.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON" }, { status: 400 });
  }
  const raw = (body as { items?: unknown })?.items;
  if (!Array.isArray(raw)) return Response.json({ error: "Expected { items: [{ kind, id, startup? }] }" }, { status: 400 });
  const items = raw
    .filter((x): x is { kind: SavedKind; id: string; startup?: unknown } => !!x && KINDS.has((x as { kind: SavedKind }).kind) && typeof (x as { id: unknown }).id === "string" && (x as { id: string }).id.length <= 2000)
    .slice(0, LOOKUP_MAX);
  return Response.json({ items: await Promise.all(items.map((x) => resolveSaved(x.kind, x.id, typeof x.startup === "string" ? x.startup.slice(0, 200) : undefined))) });
}
