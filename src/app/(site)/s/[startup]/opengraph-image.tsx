import { getStartup } from "@/data";
import { displayHq } from "@/data/places";
import { exitLabel } from "@/data/status";
import { month } from "@/design/dates";
import { OG_SIZE, OG_TYPE, OgCard, ogImage, ogLogo } from "@/design/og";
import { dossierNumbers } from "../../_edit/format";

export const alt = "Startup on Openround: funding, valuation and investors";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

/** A dossier's share image: its mark, name and one-liner, and the same numbers as its ink panel. Rendered on first request. */
export default async function Image({ params }: { params: Promise<{ startup: string }> }) {
  const s = await getStartup((await params).startup);
  if (!s) return new Response("Not found", { status: 404 });
  const numbers = dossierNumbers(s);
  const exit = exitLabel(s);
  // The meta row skips what the panel's foot already shows (an exit always sits there when there is a panel).
  const shown = new Set(numbers?.foot.map((f) => f.label));
  const exitText = exit && !shown.has(exit) ? `${exit}${s.exit?.date ? ` ${month(s.exit.date)}` : ""}` : "";
  const founded = s.founded && !shown.has("Founded") ? `Founded ${s.founded.slice(0, 4)}` : "";
  return ogImage(
    <OgCard
      mark={{ name: s.name, hue: s.hue, src: await ogLogo(s.logo) }}
      title={s.name}
      sub={s.oneLiner}
      meta={[s.category.name, s.hq && displayHq(s.hq), exitText || founded].filter((x): x is string => !!x)}
      figure={numbers?.figure}
      foot={numbers?.foot}
    />,
  );
}
