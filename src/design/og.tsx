/**
 * Share images (Open Graph, 1200×630) for links pasted into X, LinkedIn, Slack or iMessage. Drawn by next/og from the
 * site's own parts: the page colour, the brand mark, a page title block and the ink panel with its coral foot.
 * next/og renders a subset of CSS: every box is flex, sizes are px, no CSS modules, so the tokens are restated here.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cacheLife } from "next/cache";
import { ImageResponse } from "next/og";
import type { ReactElement } from "react";
import { SITE_NAME, SITE_URL } from "@/config";
import type { Hue } from "@/data/types";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/png";

const C = {
  page: "#eaeae4",
  ink: "#455754",
  coral: "#fd6960",
  text: "#1c1c1a",
  text2: "#4b4b47",
  muted: "#84847e",
  line: "#dcdcd5",
  onInk: "#f9f9f7",
  onInkMuted: "rgba(249, 249, 247, 0.62)",
  footLabel: "rgba(28, 28, 26, 0.72)",
  footRule: "rgba(28, 28, 26, 0.55)",
};
const HUE: Record<Hue, [string, string]> = {
  ink: [C.ink, C.onInk],
  coral: [C.coral, C.text],
  black: ["#2a2a27", C.onInk],
  sky: ["#5accf3", C.text],
  green: ["#75e45e", C.text],
  pink: ["#eda893", C.text],
  well: ["#e3e3dd", C.text],
};

const PAD = 56;
const PANEL = 440;
/** Width of the text column beside the panel. */
const TEXT_W = OG_SIZE.width - PAD * 2 - 48 - PANEL;

export interface OgStat {
  value: string;
  label: string;
}

/**
 * One share card. Left: brand, the entity's mark, its name and one line, then quiet facts. Right: the ink panel with
 * the number the page leads with and up to three foot stats. No figure, no panel: the text takes the full width.
 */
export function OgCard({ title, sub, meta, mark, figure, foot = [] }: { title: string; sub?: string; meta?: string[]; mark?: { name: string; hue: Hue; src: string | null; face?: boolean }; figure?: OgStat | null; foot?: OgStat[] }) {
  const width = figure ? TEXT_W : OG_SIZE.width - PAD * 2;
  const titleSize = fit(title, width * 2, 72, 44, 2);
  const facts = (meta ?? []).filter(Boolean);
  return (
    <div style={{ width: OG_SIZE.width, height: OG_SIZE.height, display: "flex", gap: 48, padding: PAD, background: C.page, fontFamily: "Figtree", color: C.text }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width, flexShrink: 0 }}>
        <Brand />
        <div style={{ display: "flex", flexDirection: "column" }}>
          {mark && <Mark {...mark} />}
          <div style={{ display: "flex", marginTop: mark ? 28 : 0, fontSize: titleSize, fontWeight: 400, lineHeight: 1.04, letterSpacing: "-0.035em" }}>{clip(title, 60)}</div>
          {sub && <div style={{ display: "flex", marginTop: 18, fontSize: 28, lineHeight: 1.35, color: C.text2, letterSpacing: "-0.01em" }}>{clip(sub, figure ? 110 : 170)}</div>}
        </div>
        <div style={{ display: "flex", fontSize: 22, color: C.muted, minHeight: 28 }}>{facts.join("  ·  ")}</div>
      </div>
      {figure && <Panel figure={figure} foot={foot.slice(0, 3)} />}
    </div>
  );
}

function Brand() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ width: 34, height: 34, borderRadius: 17, background: C.coral, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 13, height: 13, borderRadius: 7, background: C.ink }} />
      </div>
      <div style={{ display: "flex", fontSize: 28, fontWeight: 600, letterSpacing: "-0.02em" }}>{SITE_NAME}</div>
    </div>
  );
}

/** The stored logo on a white tile, or the monogram in its hue; people are circles. */
function Mark({ name, hue, src, face }: { name: string; hue: Hue; src: string | null; face?: boolean }) {
  const size = 96;
  const radius = face ? size / 2 : 24;
  if (src)
    return (
      <div style={{ width: size, height: size, borderRadius: radius, background: "#ffffff", border: `1.5px solid ${C.line}`, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain img elements */}
        <img src={src} width={face ? size : 72} height={face ? size : 72} style={{ objectFit: face ? "cover" : "contain" }} alt="" />
      </div>
    );
  const [bg, fg] = HUE[hue];
  return (
    <div style={{ width: size, height: size, borderRadius: radius, background: bg, color: fg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 36, fontWeight: 600, letterSpacing: "-0.02em" }}>
      {initialsOf(name)}
    </div>
  );
}

function Panel({ figure, foot }: { figure: OgStat; foot: OgStat[] }) {
  return (
    <div style={{ width: PANEL, flexShrink: 0, display: "flex", flexDirection: "column", background: C.ink, borderRadius: 40, overflow: "hidden" }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flexGrow: 1, padding: "40px 40px 48px" }}>
        <div style={{ display: "flex", fontSize: fit(figure.value, PANEL - 80, 132, 56), fontWeight: 300, lineHeight: 0.95, letterSpacing: "-0.035em", color: C.onInk }}>{figure.value}</div>
        <div style={{ display: "flex", marginTop: 18, fontSize: 22, lineHeight: 1.3, color: C.onInkMuted }}>{clip(figure.label, 64)}</div>
      </div>
      {foot.length > 0 && (
        <div style={{ display: "flex", marginTop: -10, padding: "30px 12px", background: C.coral, borderRadius: "40px 40px 0 0" }}>
          {foot.map((f, i) => (
            <div key={f.label} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, borderLeft: i ? `1.5px solid ${C.footRule}` : "none" }}>
              <div style={{ display: "flex", fontSize: fit(f.value, (PANEL - 24) / 3 - 32, 32, 20), letterSpacing: "-0.02em", color: C.text }}>{f.value}</div>
              <div style={{ display: "flex", fontSize: 17, color: C.footLabel }}>{clip(f.label, 16)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The card as a PNG response. Fonts load once per server; without them next/og draws its default face. */
export async function ogImage(card: ReactElement, { cache = true }: { cache?: boolean } = {}) {
  const fonts = await ogFonts();
  return new ImageResponse(card, {
    ...OG_SIZE,
    ...(fonts ? { fonts } : {}),
    // A day at the edge, then a week of serving the old image while a new one renders: the data changes daily.
    ...(cache ? { headers: { "cache-control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800" } } : {}),
  });
}

/** Figtree 300 / 400 / 600 as TrueType from Google Fonts (next/og cannot read the site's woff2). Null when unreachable. */
async function ogFonts() {
  "use cache";
  cacheLife("max");
  try {
    const css = await (await fetch("https://fonts.googleapis.com/css2?family=Figtree:wght@300;400;600")).text();
    const faces = [...css.matchAll(/font-weight:\s*(\d+);[^}]*?src:\s*url\(([^)]+)\)\s*format\('truetype'\)/g)];
    if (faces.length < 3) return null;
    return await Promise.all(
      faces.map(async ([, weight, url]) => ({ name: "Figtree", data: await (await fetch(url)).arrayBuffer(), weight: Number(weight) as 300 | 400 | 600, style: "normal" as const })),
    );
  } catch {
    return null;
  }
}

const IMAGE_TYPE: Record<string, string> = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

/**
 * A stored logo (/logos/...) as a data URI. Read from disk where public/ is present (dev, build); production
 * functions do not bundle public/logos, so there it is fetched from the site. Null when it can't be read.
 */
export async function ogLogo(path: string | null) {
  "use cache";
  cacheLife("max");
  const type = path ? IMAGE_TYPE[path.split(".").pop()!.toLowerCase()] : undefined;
  if (!path || !type || type === "image/webp") return null;
  try {
    const bytes = await readFile(join(process.cwd(), "public", path)).catch(async () => {
      const res = await fetch(`${SITE_URL}${path}`);
      if (!res.ok) throw new Error(`${res.status} ${path}`);
      return Buffer.from(await res.arrayBuffer());
    });
    return `data:${type};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Same rule as the site's Logo monogram (src/design/ui.tsx initialsOf), restated to keep CSS out of this bundle. */
function initialsOf(name: string) {
  const words = name.split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2)).toUpperCase();
}

/** Approximate advance widths of Figtree, in ems, for sizing type to a box (next/og has no shrink-to-fit). */
function ems(text: string) {
  let w = 0;
  for (const ch of text) w += /[0-9]/.test(ch) ? 0.56 : /[.,:;'·\s]/.test(ch) ? 0.27 : /[MW@%]/.test(ch) ? 0.85 : /[A-Z$]/.test(ch) ? 0.64 : /[mw]/.test(ch) ? 0.8 : /[ijlt]/.test(ch) ? 0.3 : 0.52;
  return w;
}
/** The largest size from max down to min at which text fits width (over `lines` lines). */
function fit(text: string, width: number, max: number, min: number, lines = 1) {
  const size = Math.floor((width * (lines > 1 ? 0.92 : 1)) / Math.max(ems(text), 0.01));
  return Math.max(min, Math.min(max, size));
}
/** Cut to n characters at a word boundary, with an ellipsis. */
function clip(text: string, n: number) {
  if (text.length <= n) return text;
  const cut = text.slice(0, n - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), n * 0.6)).replace(/[\s,.;:·-]+$/, "")}…`;
}
