import { getCategory, startupsIn } from "@/data";
import { money } from "@/design/money";
import { OG_SIZE, OG_TYPE, OgCard, ogImage, type OgStat } from "@/design/og";
import { plural } from "../../_edit/format";

export const alt = "Startup category on Openround: companies, funding and open roles";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

const n = (x: number) => x.toLocaleString("en-US");

/** A category's share image: money raised across its startups (else their count), its rounds, open roles and exits, and its leaders by name. */
export default async function Image({ params }: { params: Promise<{ category: string }> }) {
  const slug = (await params).category;
  const c = await getCategory(slug);
  if (!c) return new Response("Not found", { status: 404 });
  const { active, exited } = await startupsIn(slug);
  const raised = active.reduce((a, s) => a + (s.raised ?? 0), 0);
  const rounds = active.reduce((a, s) => a + s.rounds.length, 0);
  const roles = active.filter((s) => s.tier === "tracked").reduce((a, s) => a + s.roles.length, 0);
  const foot = [
    rounds > 0 && { value: n(rounds), label: "Rounds" },
    roles > 0 && { value: n(roles), label: "Open roles" },
    exited.length > 0 && { value: n(exited.length), label: "Exits" },
  ].filter((f): f is OgStat => !!f);
  return ogImage(
    <OgCard
      title={c.name}
      sub={c.label}
      meta={active.slice(0, 3).map((s) => s.name)}
      figure={raised > 0 ? { value: money(raised), label: `Raised across ${n(active.length)} ${plural(active.length, "startup")}` } : active.length ? { value: n(active.length), label: "Startups" } : null}
      foot={foot}
    />,
  );
}
