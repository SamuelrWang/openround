import { getPerson } from "@/data";
import { displayHq } from "@/data/places";
import { exitLabel } from "@/data/status";
import { OG_SIZE, OG_TYPE, OgCard, ogImage, type OgStat } from "@/design/og";
import { plural } from "../../_edit/format";

export const alt = "Person on Openround: companies and investments";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

const n = (x: number) => x.toLocaleString("en-US");

/** A person's share image: their companies, and an ink panel only when they invest. Rendered on first request. */
export default async function Image({ params }: { params: Promise<{ person: string }> }) {
  const p = await getPerson((await params).person);
  if (!p) return new Response("Not found", { status: 404 });
  const backed = new Set(p.deals.map((d) => d.startup.slug));
  const exits = new Set(p.deals.filter((d) => exitLabel(d.startup) !== null).map((d) => d.startup.slug)).size;
  const leads = p.deals.filter((d) => d.lead).length;
  const companies = [...new Set(p.companies.map((c) => c.startup.name))];
  const foot = [
    p.deals.length > backed.size && { value: n(p.deals.length), label: plural(p.deals.length, "Round") },
    leads > 0 && { value: n(leads), label: "Led" },
    exits > 0 && { value: n(exits), label: plural(exits, "Exit") },
    companies.length > 0 && { value: n(companies.length), label: plural(companies.length, "Company", "Companies") },
  ].filter((f): f is OgStat => !!f);
  return ogImage(
    <OgCard
      mark={{ name: p.name, hue: p.hue, src: null, face: true }}
      title={p.name}
      sub={p.headline || undefined}
      meta={[p.location && displayHq(p.location), companies.slice(0, 3).join(", ")].filter((x): x is string => !!x)}
      figure={backed.size ? { value: n(backed.size), label: plural(backed.size, "Angel investment") } : null}
      foot={foot}
    />,
  );
}
