import { getInvestor } from "@/data";
import { displayHq } from "@/data/places";
import { OG_SIZE, OG_TYPE, OgCard, ogImage, ogLogo, type OgStat } from "@/design/og";
import { kindLabel, plural } from "../../_edit/format";

export const alt = "Investor on Openround: portfolio, leads and exits";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

const n = (x: number) => x.toLocaleString("en-US");

/** An investor's share image: startups backed, rounds led, exits and the first deal on record. Rendered on first request. */
export default async function Image({ params }: { params: Promise<{ investor: string }> }) {
  const p = await getInvestor((await params).investor);
  if (!p) return new Response("Not found", { status: 404 });
  const i = p.investor;
  const backed = new Set(p.deals.map((d) => d.startup.slug)).size;
  const leads = p.deals.filter((d) => d.lead).length;
  const exits = p.exits.length;
  const first = p.deals.at(-1)?.round.date;
  const figure = backed ? { value: n(backed), label: plural(backed, "Startup backed", "Startups backed") } : p.alumni.length ? { value: n(p.alumni.length), label: "Alumni" } : null;
  const foot = [
    p.deals.length > 0 && { value: n(p.deals.length), label: plural(p.deals.length, "Round") },
    leads > 0 && { value: n(leads), label: "Led" },
    exits > 0 && { value: n(exits), label: plural(exits, "Exit") },
    !!first && { value: first.slice(0, 4), label: "First deal" },
  ].filter((f): f is OgStat => !!f);
  return ogImage(
    <OgCard
      mark={{ name: i.name, hue: i.hue, src: await ogLogo(i.logo) }}
      title={i.name}
      sub={p.oneLiner || undefined}
      meta={[kindLabel(p.type), p.hq && displayHq(p.hq), p.founded && `Founded ${p.founded.slice(0, 4)}`].filter((x): x is string => !!x)}
      figure={figure}
      foot={foot}
    />,
  );
}
