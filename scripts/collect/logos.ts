/**
 * npm run collect:logos [-- --only <id>] [--refresh] [--kind startups|investors] [--tier discovered] [--concurrency 6] [--no-render] [--dry [--preview <dir>]] | --apply <dir> [--skip id,id]
 * Fetches each startup's and investor's logo from its own website and stores it in the repo
 * (public/logos/<kind>/<id>.svg|png), recording the source URL and date in its YAML. The extraction paths
 * and what is rejected are in scripts/lib/logo-find.ts. Sites that block plain fetches or build their
 * <head> in JavaScript get a second pass in headless Chromium (skip with --no-render). Google's favicon
 * service is the last resort, only at 48 px or more.
 * --dry --preview <dir> stages the images plus hits.json there; --apply <dir> later writes exactly that stage
 * (images + YAML logo blocks) in one quick pass, minus any --skip ids, so a look at the images comes first.
 * Before anything is written, an image shared by three or more different companies is dropped as a
 * platform default. PNGs are trimmed, padded square and capped at 128 px. SVGs are sanitised (no scripts,
 * event handlers, foreignObject or external references) and capped at 60 KB. Logos are trademarks of
 * their owners and are not covered by the data licence.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadStore } from "../../src/data/store";
import { arg, getJson, politeFetch } from "../lib/http";
import { findLogo, regDomain, toSquarePng, type Found, type Getter, type Page } from "../lib/logo-find";
import { dataPath, today } from "../lib/yaml";

const MAX_BYTES = 5_000_000;
const only = arg("only");
const kindArg = arg("kind");
const refresh = process.argv.includes("--refresh");
const render = !process.argv.includes("--no-render");
const dry = process.argv.includes("--dry");
/** With --dry: write the images here (no YAML) to look at them first. */
const preview = arg("preview");
const tierArg = arg("tier");
const concurrency = Number(arg("concurrency") ?? 6);

const get: Getter = async (url) => {
  try {
    const res = await politeFetch(url, { headers: { Accept: "text/html,image/*,application/json,*/*" } });
    if (!res.ok) return null;
    if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) return null;
    return { buf, type: res.headers.get("content-type") ?? "", url: res.url || url, status: res.status };
  } catch {
    return null;
  }
};

async function google(website: string): Promise<Found | null> {
  const s2 = `https://www.google.com/s2/favicons?domain=${new URL(website).host}&sz=128`;
  const got = await get(s2);
  const png = got && (await toSquarePng(got.buf));
  return png ? { url: s2, ext: "png", data: png, via: "google" } : null;
}

const apply = arg("apply");
if (apply) {
  const skip = new Set((arg("skip") ?? "").split(",").filter(Boolean));
  const staged = JSON.parse(readFileSync(join(apply, "hits.json"), "utf8")) as { kind: "startups" | "investors"; id: string; ext: string; url: string; file: string; retrieved: string }[];
  let n = 0;
  for (const h of staged) {
    if (skip.has(h.id) || skip.has(`${h.kind}/${h.id}`)) continue;
    const yaml = dataPath(h.kind, `${h.id}.yaml`);
    // Gone since staging (merged, renamed, archived) or given a logo meanwhile: leave it.
    if (!existsSync(yaml) || /^logo:/m.test(readFileSync(yaml, "utf8"))) continue;
    const file = `logos/${h.kind}/${h.id}.${h.ext}`;
    mkdirSync(join("public", "logos", h.kind), { recursive: true });
    writeFileSync(join("public", file), readFileSync(join(apply, h.file)));
    recordLogo(h.kind, h.id, { file, source_url: h.url, retrieved: h.retrieved });
    n++;
  }
  console.log(`logos: applied ${n} staged logos from ${apply}`);
  process.exit(0);
}

const { store, errors } = loadStore();
if (errors.length) throw new Error("data/ has errors; run npm run data:check first");
const now = today();

// YC directory logos, keyed by registrable domain; used only for startups found through YC.
type YC = { slug: string; website: string; small_logo_thumb_url?: string };
const ycByDomain = new Map<string, { logo: string; page: string }>();
if (!kindArg || kindArg === "startups") {
  const all = (await getJson<YC[]>("https://yc-oss.github.io/api/companies/all.json")) ?? [];
  const seen = new Map<string, number>();
  for (const c of all) seen.set(regDomain(c.website), (seen.get(regDomain(c.website)) ?? 0) + 1);
  for (const c of all) {
    const d = regDomain(c.website);
    // Two YC companies on one domain cannot be told apart by domain: skip both.
    if (d && seen.get(d) === 1 && c.small_logo_thumb_url) ycByDomain.set(d, { logo: c.small_logo_thumb_url, page: `https://www.ycombinator.com/companies/${c.slug}` });
  }
}

type Job = { kind: "startups" | "investors"; id: string; name: string; website: string; yc: { logo: string; page: string } | null };
type Hit = Job & { found: Found };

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

function jobs(): Job[] {
  const out: Job[] = [];
  const add = <T extends { id: string; name: string; tier?: string; logo?: { file: string }; links: { website?: string } }>(kind: Job["kind"], docs: T[], yc: (d: T) => boolean) => {
    if (kindArg && kindArg !== kind) return;
    for (const d of docs) {
      const website = d.links.website;
      if (!website || (only && d.id !== only) || (tierArg && d.tier !== tierArg)) continue;
      if (d.logo && existsSync(join("public", d.logo.file)) && !refresh) continue;
      out.push({ kind, id: d.id, name: d.name, website, yc: yc(d) ? (ycByDomain.get(regDomain(website)) ?? null) : null });
    }
  };
  add("startups", store.startups, (d) => (d.found_via ?? []).some((f) => /ycombinator\.com/.test(f.url)) || (d.programs ?? []).some((p) => /y-combinator/.test(String((p as { program?: string }).program ?? ""))));
  add("investors", store.investors, () => false);
  return out;
}

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (next < items.length) await fn(items[next++]);
  }));
}

const queue = jobs();
console.log(`logos: ${queue.length} without a logo${ycByDomain.size ? `, YC directory ${ycByDomain.size} domains` : ""}`);
const hits = new Map<string, Hit>();
const key = (j: Job) => `${j.kind}/${j.id}`;
let done = 0;

// Pass 1: plain fetch.
const needRender: Job[] = [];
await pool(queue, concurrency, async (j) => {
  const r = await get(j.website);
  const page: Page | null = r ? { html: r.buf.toString("utf8"), url: r.url } : null;
  let found: Found | null = null;
  try {
    found = await findLogo({ get, website: j.website, name: j.name, yc: j.yc }, page);
  } catch {}
  if (found) hits.set(key(j), { ...j, found });
  else needRender.push(j);
  if (++done % 100 === 0) console.log(`  fetched ${done}/${queue.length}, ${hits.size} found`);
});
console.log(`pass 1 (fetch): ${hits.size} found, ${needRender.length} left`);

// Pass 2: headless Chromium for sites that block plain fetches or inject their <head> with JavaScript.
if (render && needRender.length) {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const rget: Getter = async (url) => {
    try {
      const res = await context.request.get(url, { timeout: 20_000, maxRedirects: 5 });
      if (!res.ok()) return null;
      const buf = await res.body();
      return buf.length > MAX_BYTES ? null : { buf, type: res.headers()["content-type"] ?? "", url: res.url(), status: res.status() };
    } catch {
      return null;
    }
  };
  let n = 0;
  await pool(needRender, 3, async (j) => {
    const p = await context.newPage();
    let page: Page | null = null;
    try {
      await p.goto(j.website, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await p.waitForTimeout(2500);
      page = { html: await p.content(), url: p.url() };
    } catch {}
    await p.close().catch(() => {});
    let found: Found | null = null;
    try {
      found = page ? await findLogo({ get: rget, website: j.website, name: j.name, yc: j.yc }, page) : null;
    } catch {}
    if (found) found.via = `rendered:${found.via}`;
    if (!found) found = await google(j.website);
    if (found) hits.set(key(j), { ...j, found });
    if (++n % 50 === 0) console.log(`  rendered ${n}/${needRender.length}, ${hits.size} found`);
  });
  await browser.close();
} else {
  await pool(needRender, concurrency, async (j) => {
    const found = await google(j.website);
    if (found) hits.set(key(j), { ...j, found });
  });
}

// Drop images shared by three or more companies (new or already stored): platform defaults, not logos.
const sha = (b: Buffer) => createHash("sha1").update(b).digest("hex");
const owners = new Map<string, Set<string>>();
for (const kind of ["startups", "investors"] as const) {
  const dir = join("public", "logos", kind);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) {
    const h = sha(readFileSync(join(dir, f)));
    if (!owners.has(h)) owners.set(h, new Set());
    owners.get(h)!.add(`${kind}/${f.replace(/\.\w+$/, "")}`);
  }
}
for (const h of hits.values()) {
  const s = sha(h.found.data);
  if (!owners.has(s)) owners.set(s, new Set());
  owners.get(s)!.add(key(h));
}
const generic: string[] = [];
for (const h of [...hits.values()]) {
  if ((owners.get(sha(h.found.data))?.size ?? 0) >= 3) {
    generic.push(key(h));
    hits.delete(key(h));
  }
}

const byVia: Record<string, number> = {};
const staged: { kind: string; id: string; ext: string; url: string; via: string; file: string; retrieved: string }[] = [];
for (const h of hits.values()) {
  byVia[h.found.via] = (byVia[h.found.via] ?? 0) + 1;
  if (dry) {
    if (preview) {
      mkdirSync(preview, { recursive: true });
      const file = `${h.kind}--${h.id}--${h.found.via.replace(/:/g, "-")}.${h.found.ext}`;
      writeFileSync(join(preview, file), h.found.data);
      staged.push({ kind: h.kind, id: h.id, ext: h.found.ext, url: h.found.url, via: h.found.via, file, retrieved: now });
    }
    continue;
  }
  mkdirSync(join("public", "logos", h.kind), { recursive: true });
  const file = `logos/${h.kind}/${h.id}.${h.found.ext}`;
  writeFileSync(join("public", file), h.found.data);
  recordLogo(h.kind, h.id, { file, source_url: h.found.url, retrieved: now });
}
if (preview && staged.length) writeFileSync(join(preview, "hits.json"), JSON.stringify(staged, null, 1));
const missing = queue.filter((j) => !hits.has(key(j))).map(key);
console.log(`logos: ${hits.size} new${dry ? " (dry run, nothing written)" : ""}, ${missing.length} still missing, ${generic.length} dropped as shared defaults`);
console.log(`by path: ${JSON.stringify(byVia)}`);
if (generic.length) console.log(`shared defaults: ${generic.join(", ")}`);
if (missing.length) console.log(`missing: ${missing.slice(0, 200).join(", ")}${missing.length > 200 ? " …" : ""}`);
