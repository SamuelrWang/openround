/**
 * Logo extraction for collect:logos. Every path reads the company's own site (or a directory that is
 * matched to it by website domain) and returns the image bytes plus the URL that proves where it came from.
 * Order, first hit wins:
 *   1. linked SVG icon (<link rel=icon type=image/svg+xml>), not a monochrome mask-icon
 *   2. linked rasters: apple-touch-icon, web-manifest icons, sized PNG icons and .ico files (largest entry)
 *   3. well-known paths on the same host: /favicon.svg, /apple-touch-icon.png, /site.webmanifest,
 *      /manifest.json, /favicon.ico
 *   4. JSON-LD Organization.logo on the homepage
 *   5. square-ish logo in the header: an inline <svg> mark or an <img> named logo inside the home link
 *      (UI icons, platform icons and photos rejected)
 *   6. og:image, only when its file name says logo/icon and it is square-ish
 *   7. press-kit / brand page on the same domain: logo files named mark/icon/symbol/logo
 *   8. GitHub org avatar, only when the homepage links to an organisation account named like the company
 *   9. accelerator directory logo (YC), only for companies found through YC and matched on domain
 * Rejected everywhere: images under 48 px, blank or near-white-only images, wide wordmarks (aspect > 1.6),
 * known default platform favicons (Wix, Squarespace, Webflow, Framer, WordPress, GoDaddy, Shopify), and
 * any page that redirected to a different domain (acquired or parked sites carry someone else's logo).
 */
import sharp from "sharp";

export const SIZE = 128;
export const MIN = 48;
const MAX_SVG = 60_000;
const MAX_ASPECT = 1.6;

export type Found = { url: string; ext: "svg" | "png"; data: Buffer; via: string };
export type Got = { buf: Buffer; type: string; url: string; status: number };
export type Getter = (url: string) => Promise<Got | null>;

/** Default favicons that site builders serve when the owner never set one. */
const GENERIC = [
  /static\.parastorage\.com\/client\/pfavico/i,
  /wix\.com\/favicon/i,
  /\/universal\/default-favicon/i,
  /squarespace\.com\/favicon/i,
  /website-files\.com\/img\/(favicon|webclip)/i,
  /webflow\.com\/img\/(favicon|webclip)/i,
  /framerusercontent\.com\/sites\/icons\/default/i,
  /framer\.com\/(favicon|images\/favicons)/i,
  /s\.w\.org\//i,
  /wp-includes\/images\/w-logo/i,
  /img1\.wsimg\.com\/isteam\/ip\/static/i,
  /cdn\.shopify\.com\/shopifycloud\/(web\/assets|shopify\/assets)\/.*favicon/i,
  /\/(company\/thumb\/missing|missing)\.png/i,
];
export const isGeneric = (u: string) => GENERIC.some((r) => r.test(u));

const SECOND_LEVEL = new Set(["co", "com", "org", "net", "ac", "gov", "edu", "ltd", "plc"]);
/** Registrable domain, roughly: last two labels, or three under a two-letter country code with co/com/org. */
export function regDomain(u: string): string {
  let h: string;
  try {
    h = new URL(u).hostname.toLowerCase().replace(/^www\d?\./, "");
  } catch {
    return "";
  }
  const p = h.split(".");
  if (p.length >= 3 && p[p.length - 1].length === 2 && SECOND_LEVEL.has(p[p.length - 2])) return p.slice(-3).join(".");
  return p.slice(-2).join(".");
}

export function attrs(tag: string) {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z:_-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? "";
  return out;
}
const sizeOf = (s?: string) => Math.max(0, ...(s ?? "").split(/\s+/).map((x) => Number(x.split("x")[0]) || 0));
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x2F;/gi, "/").replace(/&#39;/g, "'");

export function sanitizeSvg(svg: string): string | null {
  let s = svg.replace(/<\?xml[^>]*>/g, "").replace(/<!DOCTYPE[^>]*>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
  s = s.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, "");
  s = s.replace(/(href|xlink:href)\s*=\s*("|')(?!#|data:image\/(png|jpeg|gif|webp);)[^"']*\2/gi, "");
  s = s.replace(/url\((?!#)[^)]*\)/gi, "none");
  const open = s.match(/<svg[^>]*>/i)?.[0];
  if (!open) return null;
  let o = open;
  if (!/xmlns=/i.test(o)) o = o.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  if (!/viewBox=/i.test(o)) {
    const w = Number(o.match(/\swidth="([\d.]+)/)?.[1]);
    const h = Number(o.match(/\sheight="([\d.]+)/)?.[1]);
    if (!w || !h) return null;
    o = o.replace(/<svg/i, `<svg viewBox="0 0 ${w} ${h}"`);
  }
  s = s.replace(open, o).trim();
  return s.length <= MAX_SVG ? s : null;
}

/** Decode an .ico: the largest entry, PNG-in-ICO or 32/24/8/4-bit BMP. Returns PNG bytes. */
export async function icoToPng(buf: Buffer): Promise<Buffer | null> {
  if (buf.length < 6 || buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) return null;
  const n = buf.readUInt16LE(4);
  const entries = [];
  for (let i = 0; i < n; i++) {
    const o = 6 + i * 16;
    if (o + 16 > buf.length) break;
    entries.push({ w: buf[o] || 256, size: buf.readUInt32LE(o + 8), off: buf.readUInt32LE(o + 12) });
  }
  entries.sort((a, b) => b.w - a.w);
  for (const e of entries) {
    if (e.off + e.size > buf.length || e.size < 40) continue;
    const d = buf.subarray(e.off, e.off + e.size);
    if (d.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return Buffer.from(d);
    try {
      const hs = d.readUInt32LE(0);
      const w = d.readInt32LE(4);
      const h = Math.abs(d.readInt32LE(8)) / 2;
      const bpp = d.readUInt16LE(14);
      if (!w || !h || w > 512) continue;
      const colors = bpp <= 8 ? d.readUInt32LE(32) || 1 << bpp : 0;
      const pal = hs;
      const px = hs + colors * 4;
      const stride = Math.ceil((w * bpp) / 32) * 4;
      const maskStride = Math.ceil(w / 32) * 4;
      const maskOff = px + stride * h;
      const out = Buffer.alloc(w * h * 4);
      let anyAlpha = false;
      for (let y = 0; y < h; y++) {
        const row = px + (h - 1 - y) * stride;
        for (let x = 0; x < w; x++) {
          let r = 0, g = 0, b = 0, a = 255;
          if (bpp === 32) [b, g, r, a] = [d[row + x * 4], d[row + x * 4 + 1], d[row + x * 4 + 2], d[row + x * 4 + 3]];
          else if (bpp === 24) [b, g, r] = [d[row + x * 3], d[row + x * 3 + 1], d[row + x * 3 + 2]];
          else if (bpp === 8 || bpp === 4 || bpp === 1) {
            const bit = x * bpp;
            const byte = d[row + (bit >> 3)];
            const idx = (byte >> (8 - bpp - (bit & 7))) & ((1 << bpp) - 1);
            [b, g, r] = [d[pal + idx * 4], d[pal + idx * 4 + 1], d[pal + idx * 4 + 2]];
          } else return null;
          if (bpp === 32 && a) anyAlpha = true;
          const t = y * w * 4 + x * 4;
          out[t] = r;
          out[t + 1] = g;
          out[t + 2] = b;
          out[t + 3] = a;
        }
      }
      // 32-bit with an empty alpha channel, and every other depth, take transparency from the AND mask.
      if (bpp !== 32 || !anyAlpha) {
        for (let y = 0; y < h; y++) {
          const row = maskOff + (h - 1 - y) * maskStride;
          if (row + maskStride > d.length) break;
          for (let x = 0; x < w; x++) out[y * w * 4 + x * 4 + 3] = (d[row + (x >> 3)] >> (7 - (x & 7))) & 1 ? 0 : 255;
        }
      }
      return await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
    } catch {
      continue;
    }
  }
  return null;
}

/** Blank, near-white-only or near-transparent images read as an empty circle on the off-white page. */
async function blank(png: Buffer): Promise<boolean> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let opaque = 0, dark = 0;
  let sum = 0, sum2 = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i + 3] < 40) continue;
    opaque++;
    const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sum += l;
    sum2 += l * l;
    if (l < 225) dark++;
  }
  const px = info.width * info.height;
  if (opaque < px * 0.03) return true;
  if (dark < opaque * 0.02) return true;
  const sd = Math.sqrt(Math.max(0, sum2 / opaque - (sum / opaque) ** 2));
  // A fully opaque flat square is a blank tile, not a mark.
  return opaque > px * 0.97 && sd < 3;
}

/** GitHub's generated identicon: light grey (240) background, one other colour on a 5×5 grid. */
async function identicon(png: Buffer): Promise<boolean> {
  const { data, info } = await sharp(png).removeAlpha().resize(50, 50, { kernel: "nearest" }).raw().toBuffer({ resolveWithObject: true });
  const colors = new Set<string>();
  for (let i = 0; i < data.length; i += info.channels) colors.add(`${data[i] >> 3},${data[i + 1] >> 3},${data[i + 2] >> 3}`);
  return colors.size <= 3 && data[0] === 240 && data[1] === 240 && data[2] === 240;
}

/** Platform and social icons that sit in headers next to the real logo. */
const PLATFORM = /twitter|x-logo|linkedin|facebook|instagram|youtube|tiktok|github|google|chrome|apple|app-?store|play-?store|whatsapp|discord|telegram/i;

/** A logo mark, not a UI icon: enough path data, and not only thin strokes. */
function markLike(svg: string): boolean {
  if (/class\s*=\s*["'][^"']*\b(icon|chevron|arrow|caret|menu|close|search|hamburger)/i.test(svg.slice(0, 400))) return false;
  const d = [...svg.matchAll(/\sd\s*=\s*["']([^"']*)["']/gi)].reduce((n, m) => n + m[1].length, 0);
  const shapes = (svg.match(/<(path|rect|circle|ellipse|polygon|text|image)\b/gi) ?? []).length;
  const strokeOnly = /fill\s*=\s*["']none["']/i.test(svg.slice(0, 400)) && /stroke/i.test(svg);
  return !strokeOnly && (d >= 400 || (shapes >= 3 && d >= 200) || /<(text|image)\b/i.test(svg));
}

/** A photo or screenshot: fully opaque with many distinct colours. */
async function photo(png: Buffer): Promise<boolean> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const colors = new Set<number>();
  let opaque = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i + 3] > 250) opaque++;
    colors.add(((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3));
  }
  return opaque > info.width * info.height * 0.95 && colors.size > 1500;
}

/** Raster → trimmed, square, 128 px PNG; null when too small, too wide or blank. */
export async function toSquarePng(buf: Buffer, { maxAspect = Infinity } = {}): Promise<Buffer | null> {
  try {
    let input = buf;
    if (input.length >= 6 && input.readUInt32LE(0) === 0x00010000) input = (await icoToPng(input)) ?? Buffer.alloc(0);
    if (!input.length) return null;
    const img = sharp(input, { failOn: "none", density: 300 });
    const meta = await img.metadata();
    if (!meta.width || !meta.height || Math.min(meta.width, meta.height) < MIN) return null;
    const trimmed = await sharp(input, { failOn: "none", density: 300 }).trim({ threshold: 10 }).toBuffer({ resolveWithObject: true }).catch(() => null);
    const tw = trimmed?.info.width ?? meta.width;
    const th = trimmed?.info.height ?? meta.height;
    if (Math.max(tw, th) / Math.max(1, Math.min(tw, th)) > maxAspect) return null;
    const out = await sharp(trimmed?.data ?? input)
      .resize(SIZE, SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9 })
      .toBuffer();
    return (await blank(out)) ? null : out;
  } catch {
    return null;
  }
}

/** SVG → sanitised text, when it renders as a visible, square-ish mark. */
async function svgOk(text: string, maxAspect: number): Promise<string | null> {
  const clean = sanitizeSvg(text);
  if (!clean) return null;
  const vb = clean.match(/viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (vb && Math.max(+vb[1], +vb[2]) / Math.max(0.01, Math.min(+vb[1], +vb[2])) > maxAspect) return null;
  try {
    const png = await sharp(Buffer.from(clean), { density: 144 }).resize(SIZE, SIZE, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    return (await blank(png)) ? null : clean;
  } catch {
    return null;
  }
}

/** The bytes at `url` as a logo: SVG kept as SVG, everything else a square PNG. */
async function image(get: Getter, url: string, via: string, { maxAspect = Infinity, proof }: { maxAspect?: number; proof?: string } = {}): Promise<Found | null> {
  if (!url || isGeneric(url)) return null;
  const r = await get(url);
  if (!r || isGeneric(r.url)) return null;
  const head = r.buf.subarray(0, 300).toString("utf8");
  const src = proof ?? (url.startsWith("data:") ? "" : url);
  if (!src) return null;
  if (/svg/i.test(r.type) || /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg/i.test(head)) {
    const clean = await svgOk(r.buf.toString("utf8"), maxAspect);
    return clean ? { url: src, ext: "svg", data: Buffer.from(clean), via } : null;
  }
  if (/text\/html/i.test(r.type)) return null;
  const png = await toSquarePng(r.buf, { maxAspect });
  return png ? { url: src, ext: "png", data: png, via } : null;
}

/** data: URIs from the page itself. */
async function dataUri(uri: string): Promise<Got | null> {
  const m = uri.match(/^data:([^;,]+)(;base64)?,([\s\S]*)$/);
  if (!m) return null;
  const buf = m[2] ? Buffer.from(m[3], "base64") : Buffer.from(decodeURIComponent(m[3]));
  return { buf, type: m[1], url: uri, status: 200 };
}

/** Outer HTML of the first balanced <svg>…</svg> starting at `start`. */
function svgAt(html: string, start: number): string | null {
  const re = /<\/?svg\b[^>]*>/gi;
  re.lastIndex = start;
  let depth = 0;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    if (m[0][1] === "/") depth--;
    else if (!m[0].endsWith("/>")) depth++;
    if (depth === 0) return html.slice(start, m.index + m[0].length);
  }
  return null;
}

const HOME = (href: string, base: string) => {
  try {
    const u = new URL(decode(href), base);
    return regDomain(u.toString()) === regDomain(base) && (u.pathname === "/" || u.pathname === "" || /^\/[a-z]{2}(-[a-z]{2})?\/?$/i.test(u.pathname));
  } catch {
    return false;
  }
};

export type Page = { html: string; url: string };
export type Ctx = { get: Getter; website: string; name: string; yc?: { logo: string; page: string } | null };

export async function findLogo(ctx: Ctx, page: Page | null): Promise<Found | null> {
  const { get, website } = ctx;
  const home = page && regDomain(page.url) === regDomain(website) ? page : null;
  const html = home?.html ?? "";
  const base = home?.url ?? website;
  const abs = (h: string) => {
    try {
      return new URL(decode(h), base).toString();
    } catch {
      return "";
    }
  };
  const fetchAny: Getter = (u) => (u.startsWith("data:") ? dataUri(u) : get(u));
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => attrs(m[0])).filter((a) => a.href);
  const rel = (a: Record<string, string>) => (a.rel ?? "").toLowerCase();

  // 1. linked SVG icon
  for (const a of links.filter((a) => rel(a).includes("icon") && !rel(a).includes("mask") && (a.type === "image/svg+xml" || /\.svg(\?|$)/i.test(a.href)))) {
    const f = await image(fetchAny, abs(a.href), "link-svg", { proof: a.href.startsWith("data:") ? base : undefined });
    if (f) return f;
  }

  // 2. linked rasters, largest first (.ico decoded to its largest entry)
  const rasters: { href: string; size: number }[] = [];
  for (const a of links.filter((a) => rel(a).includes("apple-touch-icon"))) rasters.push({ href: abs(a.href), size: sizeOf(a.sizes) || 180 });
  const manifestHrefs = links.filter((a) => rel(a) === "manifest").map((a) => abs(a.href));
  if (home) manifestHrefs.push(new URL("/site.webmanifest", base).toString(), new URL("/manifest.json", base).toString());
  for (const href of [...new Set(manifestHrefs)]) {
    const m = await get(href);
    try {
      const json = JSON.parse(m?.buf.toString("utf8") ?? "{}") as { icons?: { src: string; sizes?: string; purpose?: string }[] };
      for (const i of json.icons ?? []) if (!(i.purpose ?? "").includes("monochrome")) rasters.push({ href: new URL(i.src, m!.url).toString(), size: sizeOf(i.sizes) });
      if (json.icons?.length) break;
    } catch {}
  }
  for (const a of links.filter((a) => rel(a).includes("icon") && !rel(a).includes("apple") && !rel(a).includes("mask") && !/\.svg(\?|$)/i.test(a.href))) rasters.push({ href: abs(a.href), size: sizeOf(a.sizes) || (/\.ico(\?|$)/i.test(a.href) ? 32 : 0) });
  rasters.sort((x, y) => y.size - x.size);
  const tried = new Set<string>();
  for (const r of rasters) {
    if (!r.href || tried.has(r.href)) continue;
    tried.add(r.href);
    const f = await image(fetchAny, r.href, "link-raster", { proof: r.href.startsWith("data:") ? base : undefined });
    if (f) return f;
  }

  // 3. well-known paths on the site's own host
  if (home) {
    for (const p of ["/favicon.svg", "/apple-touch-icon.png", "/apple-touch-icon-precomposed.png", "/favicon.ico"]) {
      const u = new URL(p, base).toString();
      if (tried.has(u)) continue;
      const r = await get(u);
      if (!r || r.status !== 200 || regDomain(r.url) !== regDomain(website)) continue;
      const f = await image(async () => r, u, "well-known");
      if (f) return f;
    }
  }

  // 4. JSON-LD Organization.logo
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let json: unknown;
    try {
      json = JSON.parse(m[1].trim());
    } catch {
      continue;
    }
    const stack: unknown[] = [json];
    const logos: string[] = [];
    while (stack.length) {
      const x = stack.pop();
      if (Array.isArray(x)) stack.push(...x);
      else if (x && typeof x === "object") {
        const o = x as Record<string, unknown>;
        const t = String(o["@type"] ?? "");
        if (/Organization|Corporation|LocalBusiness/i.test(t) && o.logo) {
          const l = o.logo as string | { url?: string; contentUrl?: string };
          const u = typeof l === "string" ? l : l.url ?? l.contentUrl;
          if (u) logos.push(u);
        }
        stack.push(...Object.values(o).filter((v) => v && typeof v === "object"));
      }
    }
    for (const l of logos) {
      const f = await image(fetchAny, abs(l), "json-ld", { maxAspect: MAX_ASPECT });
      if (f) return f;
    }
  }

  // 5. header logo: inline <svg> or <img> inside the link to the home page. A review of the first run found
  // most other header SVGs were UI icons (chevrons, arrows, search, menu) and other header images were photos.
  if (html) {
    const top = html.slice(0, Math.max(html.search(/<\/header>/i), 0) || 200_000);
    const cands: { kind: "svg" | "img"; at: number; tag: string }[] = [];
    for (const a of top.matchAll(/<a\b[^>]*>/gi)) {
      const at = attrs(a[0]);
      const end = top.indexOf("</a>", a.index!);
      if (end < 0) continue;
      const inner = top.slice(a.index! + a[0].length, end);
      const isHome = at.href && HOME(at.href, base);
      if (!isHome) continue;
      const s = inner.search(/<svg\b/i);
      if (s >= 0) cands.push({ kind: "svg", at: a.index! + a[0].length + s, tag: "" });
      const img = inner.match(/<img\b[^>]*>/i);
      if (img) cands.push({ kind: "img", at: 0, tag: img[0] });
      if (cands.length >= 4) break;
    }
    for (const c of cands.slice(0, 4)) {
      if (c.kind === "svg") {
        const svg = svgAt(top, c.at);
        const clean = svg && markLike(svg) && (await svgOk(svg, MAX_ASPECT));
        if (clean) return { url: base, ext: "svg", data: Buffer.from(clean), via: "header-svg" };
      } else {
        const a = attrs(c.tag);
        if (!/logo/i.test(`${a.class ?? ""} ${a.id ?? ""} ${a.alt ?? ""} ${a.src ?? ""}`) || PLATFORM.test(`${a.src ?? ""} ${a.alt ?? ""}`)) continue;
        const src = a.src && !a.src.startsWith("data:image/gif") ? a.src : (a["data-src"] ?? a.srcset?.split(/\s+/)[0] ?? "");
        const f = src && (await image(fetchAny, abs(src), "header-img", { maxAspect: MAX_ASPECT, proof: src.startsWith("data:") ? base : undefined }));
        if (f && !(f.ext === "png" && (await photo(f.data)))) return f;
      }
    }
  }

  // 6. og:image, only when it is named as a logo or icon
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    if (!/^(og:image|twitter:image)$/i.test(a.property ?? a.name ?? "") || !a.content) continue;
    const u = abs(a.content);
    let path = "";
    try {
      path = new URL(u).pathname;
    } catch {}
    if (!/logo|icon|brandmark|symbol|avatar/i.test(path)) continue;
    const f = await image(fetchAny, u, "og-image", { maxAspect: MAX_ASPECT });
    if (f) return f;
  }

  // 7. press kit / brand page on the same domain
  if (home) {
    const pages = [...new Set([...html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["']/gi)].map((m) => abs(m[1])).filter((u) => u && regDomain(u) === regDomain(website) && /\/(press|brand|media)[-_]?(kit|assets|resources|guidelines)?\/?$|\/newsroom\/?$|\/brand-?(assets|guidelines|kit)\/?$/i.test(new URL(u).pathname)))].slice(0, 2);
    for (const p of pages) {
      const r = await get(p);
      if (!r || regDomain(r.url) !== regDomain(website)) continue;
      const text = r.buf.toString("utf8");
      const files = [...text.matchAll(/(?:href|src)\s*=\s*["']([^"']+\.(?:svg|png)(?:\?[^"']*)?)["']/gi)]
        .map((m) => new URL(decode(m[1]), r.url).toString())
        .filter((u) => /logo|mark|icon|symbol/i.test(new URL(u).pathname));
      files.sort((x, y) => Number(/mark|icon|symbol/i.test(y)) - Number(/mark|icon|symbol/i.test(x)));
      for (const u of [...new Set(files)].slice(0, 6)) {
        const f = await image(fetchAny, u, "press-kit", { maxAspect: MAX_ASPECT });
        if (f) return f;
      }
    }
  }

  // 8. GitHub org avatar, when the homepage links to the org
  if (html) {
    const RESERVED = /^(features|sponsors|login|about|pricing|topics|marketplace|enterprise|orgs|apps|settings|collections|explore|security|site|contact|join|github)$/i;
    const orgs = new Map<string, number>();
    for (const m of html.matchAll(/https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]{1,39})(?=[/"'?#\s])/g)) if (!RESERVED.test(m[1])) orgs.set(m[1].toLowerCase(), (orgs.get(m[1].toLowerCase()) ?? 0) + 1);
    const org = [...orgs.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const words = [ctx.name, regDomain(website).split(".")[0]].map((x) => x.toLowerCase().replace(/[^a-z0-9]/g, "")).filter((x) => x.length >= 3);
    const flat = org?.replace(/[^a-z0-9]/g, "") ?? "";
    // The org must be named like the company, and be an organisation (a personal account's avatar is a face).
    const named = !!flat && words.some((w) => flat.includes(w) || w.includes(flat));
    const info = named ? await get(`https://api.github.com/users/${org}`) : null;
    const isOrg = (() => {
      try {
        return (JSON.parse(info?.buf.toString("utf8") ?? "{}") as { type?: string }).type === "Organization";
      } catch {
        return false;
      }
    })();
    if (org && isOrg) {
      const u = `https://github.com/${org}.png?size=256`;
      const r = await get(u);
      if (r && !(await identicon(r.buf).catch(() => true))) {
        const png = await toSquarePng(r.buf);
        if (png) return { url: `https://github.com/${org}`, ext: "png", data: png, via: "github" };
      }
    }
  }

  // 9. accelerator directory logo, matched on domain by the caller
  if (ctx.yc?.logo && !isGeneric(ctx.yc.logo)) {
    const f = await image(get, ctx.yc.logo, "yc", { proof: ctx.yc.page });
    if (f) return f;
  }
  return null;
}
