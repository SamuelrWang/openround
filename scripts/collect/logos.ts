/**
 * npm run collect:logos [-- --only <id>] [--refresh] [--kind startups|investors] [--tier discovered] [--concurrency 6]
 * Fetches each startup's and investor's logo from its own website and stores it in the repo
 * (public/logos/<kind>/<id>.svg|png), recording the source URL and date in its YAML. Order:
 *   1. a linked SVG icon (<link rel=icon type=image/svg+xml>), not a monochrome mask-icon
 *   2. apple-touch-icon (largest)
 *   3. web-manifest icons and sized PNG favicons (largest, at least 48 px)
 *   4. Google's favicon service, only when nothing else exists, and only if it is at least 48 px
 * Inline SVG wordmarks are skipped on purpose: they are wide and unreadable at avatar size.
 * PNGs are trimmed, padded square and capped at 128 px. SVGs are sanitised (no scripts, event
 * handlers, foreignObject or external references) and capped at 60 KB. Logos are trademarks of
 * their owners and are not covered by the data licence.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { loadStore } from "../../src/data/store";
import { arg, politeFetch } from "../lib/http";
import { dataPath, today } from "../lib/yaml";

const SIZE = 128;
const MIN = 48;
const MAX_SVG = 60_000;
const only = arg("only");
const kindArg = arg("kind");
const refresh = process.argv.includes("--refresh");
const tierArg = arg("tier");
const concurrency = Number(arg("concurrency") ?? 6);

type Found = { url: string; ext: "svg" | "png"; data: Buffer };

function attrs(tag: string) {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? "";
  return out;
}
const sizeOf = (s?: string) => Math.max(0, ...(s ?? "").split(/\s+/).map((x) => Number(x.split("x")[0]) || 0));

async function get(url: string) {
  try {
    const res = await politeFetch(url, { headers: { Accept: "text/html,image/*,application/json,*/*" } });
    if (!res.ok) return null;
    return { buf: Buffer.from(await res.arrayBuffer()), type: res.headers.get("content-type") ?? "", url: res.url || url };
  } catch {
    return null;
  }
}

export function sanitizeSvg(svg: string): string | null {
  let s = svg.replace(/<\?xml[^>]*>/g, "").replace(/<!DOCTYPE[^>]*>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, "");
  s = s.replace(/(href|xlink:href)\s*=\s*("|')(?!#|data:image\/(png|jpeg|gif|webp);)[^"']*\2/gi, "");
  s = s.replace(/url\((?!#)[^)]*\)/gi, "none");
  const open = s.match(/<svg[^>]*>/i)?.[0];
  if (!open) return null;
  if (!/viewBox=/i.test(open)) {
    const w = Number(open.match(/\swidth="([\d.]+)/)?.[1]);
    const h = Number(open.match(/\sheight="([\d.]+)/)?.[1]);
    if (!w || !h) return null;
    s = s.replace(open, open.replace(/<svg/i, `<svg viewBox="0 0 ${w} ${h}"`));
  }
  s = s.trim();
  return s.length <= MAX_SVG ? s : null;
}

async function toSquarePng(buf: Buffer): Promise<Buffer | null> {
  try {
    const img = sharp(buf, { failOn: "none" });
    const meta = await img.metadata();
    if (!meta.width || !meta.height || Math.min(meta.width, meta.height) < MIN) return null;
    const trimmed = await img.trim({ threshold: 10 }).toBuffer().catch(() => buf);
    return await sharp(trimmed).resize(SIZE, SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 9 }).toBuffer();
  } catch {
    return null;
  }
}

async function findLogo(website: string): Promise<Found | null> {
  const page = await get(website);
  const html = page?.buf.toString("utf8") ?? "";
  const base = page?.url ?? website;
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => attrs(m[0])).filter((a) => a.href);
  const abs = (h: string) => {
    try {
      return new URL(h, base).toString();
    } catch {
      return "";
    }
  };
  const rel = (a: Record<string, string>) => (a.rel ?? "").toLowerCase();

  const svgIcons = links.filter((a) => rel(a).includes("icon") && !rel(a).includes("mask") && (a.type === "image/svg+xml" || /\.svg(\?|$)/i.test(a.href)));
  for (const a of svgIcons) {
    const r = await get(abs(a.href));
    const clean = r && sanitizeSvg(r.buf.toString("utf8"));
    // An inline data: icon came from the page itself, so the page is its source.
    if (clean) return { url: a.href.startsWith("data:") ? base : abs(a.href), ext: "svg", data: Buffer.from(clean) };
  }

  const rasters: { href: string; size: number }[] = [];
  for (const a of links.filter((a) => rel(a).includes("apple-touch-icon"))) rasters.push({ href: abs(a.href), size: sizeOf(a.sizes) || 180 });
  const manifest = links.find((a) => rel(a) === "manifest");
  if (manifest) {
    const m = await get(abs(manifest.href));
    try {
      const json = JSON.parse(m?.buf.toString("utf8") ?? "{}") as { icons?: { src: string; sizes?: string; purpose?: string }[] };
      for (const i of json.icons ?? []) if (!(i.purpose ?? "").includes("monochrome")) rasters.push({ href: new URL(i.src, m!.url).toString(), size: sizeOf(i.sizes) });
    } catch {}
  }
  for (const a of links.filter((a) => rel(a).includes("icon") && !rel(a).includes("apple") && !/\.(svg|ico)(\?|$)/i.test(a.href))) rasters.push({ href: abs(a.href), size: sizeOf(a.sizes) });
  rasters.sort((x, y) => y.size - x.size);
  for (const r of rasters) {
    if (!r.href) continue;
    const got = await get(r.href);
    const png = got && (await toSquarePng(got.buf));
    if (png) return { url: r.href.startsWith("data:") ? base : r.href, ext: "png", data: png };
  }

  const host = new URL(website).host;
  const s2 = `https://www.google.com/s2/favicons?domain=${host}&sz=128`;
  const got = await get(s2);
  const png = got && (await toSquarePng(got.buf));
  return png ? { url: s2, ext: "png", data: png } : null;
}

const { store, errors } = loadStore();
if (errors.length) throw new Error("data/ has errors; run npm run data:check first");
const now = today();
const stats = { found: 0, skipped: 0, missing: [] as string[], bySource: { svg: 0, png: 0, s2: 0 } };

/**
 * Record the logo in the YAML with a minimal text edit (insert or replace the `logo:` block only), so
 * hand-written files are never reformatted.
 */
function recordLogo(kind: "startups" | "investors", id: string, logo: { file: string; source_url: string; retrieved: string }) {
  const path = dataPath(kind, `${id}.yaml`);
  const text = readFileSync(path, "utf8");
  const block = `logo:\n  file: ${logo.file}\n  source_url: ${logo.source_url}\n  retrieved: ${logo.retrieved}\n`;
  const existing = text.match(/^logo:\n(?:  .*\n)+/m);
  if (existing) return writeFileSync(path, text.replace(existing[0], block));
  const anchors = kind === "startups" ? /^(valuation_usd_m|total_raised_usd_m|links|ats|news_query|last_verified):/m : /^(links|source):/m;
  const at = text.search(anchors);
  if (at >= 0) writeFileSync(path, text.slice(0, at) + block + text.slice(at));
}

async function run<T extends { id: string; logo?: { file: string; source_url: string; retrieved: string }; tier?: string }>(kind: "startups" | "investors", docs: T[], site: (d: T) => string | undefined) {
  if (kindArg && kindArg !== kind) return;
  mkdirSync(join("public", "logos", kind), { recursive: true });
  const queue = docs.filter((d) => (!only || d.id === only) && (!tierArg || d.tier === tierArg) && site(d));
  let next = 0;
  async function worker() {
    while (next < queue.length) {
      const d = queue[next++];
      const website = site(d)!;
      if (d.logo && existsSync(join("public", d.logo.file)) && !refresh) {
        stats.skipped++;
        continue;
      }
      let found: Found | null = null;
      try {
        found = await findLogo(website);
      } catch {
        found = null;
      }
      if (!found) {
        stats.missing.push(`${kind}/${d.id}`);
        continue;
      }
      const file = `logos/${kind}/${d.id}.${found.ext}`;
      writeFileSync(join("public", file), found.data);
      recordLogo(kind, d.id, { file, source_url: found.url, retrieved: now });
      stats.found++;
      if (found.url.includes("google.com/s2")) stats.bySource.s2++;
      else stats.bySource[found.ext]++;
      if (stats.found % 100 === 0) console.log(`${stats.found} logos so far (${next}/${queue.length})`);
    }
  }
  // Different sites in parallel; politeFetch still spaces requests to any one host.
  await Promise.all(Array.from({ length: concurrency }, worker));
}

await run("startups", store.startups, (d) => d.links.website);
await run("investors", store.investors, (d) => d.links.website);
console.log(`logos: ${stats.found} new, ${stats.skipped} kept, ${stats.missing.length} missing (svg ${stats.bySource.svg}, png ${stats.bySource.png}, google ${stats.bySource.s2})`);
if (stats.missing.length) console.log(`missing: ${stats.missing.slice(0, 200).join(", ")}${stats.missing.length > 200 ? " …" : ""}`);
