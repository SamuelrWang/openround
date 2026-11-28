/**
 * npm run collect:shots [-- --only <id,id>] [--refresh [--prune]] [--tier tracked|discovered|all] [--limit 50] [--concurrency 4]
 * Captures the top of each startup's own homepage with headless Chromium and stores it in the repo
 * (public/shots/<id>.webp, 1600×800, ~40–70 KB), so dossiers show a preview without hotlinking anyone. The
 * manifest public/shots/index.json records the page that was captured and the date, per startup; it
 * is bot output, kept apart from data/ so collector and human edits never conflict.
 * A capture is dropped (and the old one kept) when the page answers with an error status, looks like
 * a bot wall or error page, or is nearly blank. Cookie banners are hidden with CSS, never clicked.
 * Default tier: tracked. Screenshots show the owner's site and trademarks; not covered by the data licence.
 * Needs the Chromium build that playwright-core expects: npx playwright-core install chromium-headless-shell
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type BrowserContext } from "playwright-core";
import sharp from "sharp";
import { loadStore } from "../../src/data/store";
import { arg } from "../lib/http";
import { today } from "../lib/yaml";

export const SHOTS_DIR = join("public", "shots");
const MANIFEST = join(SHOTS_DIR, "index.json");
const VIEW = { width: 1280, height: 800 };
const CROP = { width: 1280, height: 640 };
/** Captured at 2× and stored at 1600×800, so the shot stays sharp on retina screens at full column width. */
const SCALE = 2;
const OUT = { width: 1600, height: 800 };

const only = arg("only")?.split(",");
const refresh = process.argv.includes("--refresh");
/** With --refresh: a failed recapture deletes the stored shot instead of keeping it. */
const prune = process.argv.includes("--prune");
const tier = arg("tier") ?? "tracked";
const limit = Number(arg("limit") ?? Infinity);
const concurrency = Number(arg("concurrency") ?? 4);

type Entry = { file: string; source_url: string; retrieved: string };
const manifest: Record<string, Entry> = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};
const save = () => {
  writeFileSync(`${MANIFEST}.tmp`, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b))), null, 1) + "\n");
  renameSync(`${MANIFEST}.tmp`, MANIFEST);
};

const WALL = /just a moment|attention required|access denied|forbidden|not found|page not found|404|403|502|503|bad gateway|service unavailable|security check|are you a robot|captcha|domain (is )?for sale|parked|coming soon|under construction|site not found|account suspended/i;
/** Bot checks drawn over a real page: matched at any text length. */
const CHECK = /couldn.t verify the security|verify(ing)? (that )?you are (a )?human|checking (if the site connection is secure|your browser)|enable javascript and cookies to continue/i;
/** Common consent / chat overlays. Hidden, never clicked: no terms are accepted. */
const HIDE = [
  "#onetrust-banner-sdk", "#onetrust-consent-sdk", "#CybotCookiebotDialog", "#usercentrics-root", ".cky-consent-container", "#cookiescript_injected",
  "#hs-eu-cookie-confirmation", ".osano-cm-window", "#truste-consent-track", ".truste_overlay", "#didomi-host", ".fc-consent-root", "#termly-code-snippet-support",
  "[id*='cookie-banner' i]", "[class*='cookie-banner' i]", "[id*='cookieconsent' i]", "[class*='cookieconsent' i]", "[class*='CookieConsent' i]", "[aria-label*='cookie' i][role='dialog']",
  "#intercom-container", ".intercom-lightweight-app", "#hubspot-messages-iframe-container", "#drift-widget-container", ".crisp-client", "#chat-widget-container",
].join(",");

/**
 * Runs in the page: hides fixed or sticky layers that are consent, cookie or country/language pickers
 * (by their text), and empty full-screen backdrops left behind them. Nothing is clicked.
 */
function hideOverlays() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
    const cs = getComputedStyle(el);
    if (cs.position !== "fixed" && cs.position !== "sticky") continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const text = (el.innerText || "").slice(0, 2000);
    const picker = /cookie|consent|gdpr|privacy (settings|preferences)|we use (cookies|tracking)|choose your (country|region|language)|select your (country|region|language)/i.test(text);
    const backdrop = r.width >= vw * 0.9 && r.height >= vh * 0.9 && text.trim().length < 3;
    if ((picker && r.height < vh * 0.95) || backdrop) el.style.setProperty("display", "none", "important");
  }
  document.documentElement.style.setProperty("overflow", "auto", "important");
  document.body.style.setProperty("overflow", "auto", "important");
}

/** Nearly one colour = blank, still loading, or a splash screen. */
async function blank(png: Buffer) {
  const { channels } = await sharp(png).stats();
  if (Math.max(...channels.slice(0, 3).map((c) => c.stdev)) < 6) return true;
  const grey = await sharp(png).greyscale().resize(320, 160).raw().toBuffer();
  const bins = new Array(32).fill(0);
  for (const v of grey) bins[v >> 3]++;
  return Math.max(...bins) / grey.length >= 0.97;
}

async function capture(browser: Browser, url: string): Promise<{ data: Buffer; url: string } | null> {
  let ctx: BrowserContext | undefined;
  try {
    ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: SCALE, reducedMotion: "reduce", locale: "en-US", javaScriptEnabled: true });
    const page = await ctx.newPage();
    const res = await page.goto(url, { waitUntil: "load", timeout: 30_000 }).catch(() => null);
    if (!res || res.status() >= 400) return null;
    await page.waitForLoadState("networkidle", { timeout: 6_000 }).catch(() => {});
    await page.addStyleTag({ content: `${HIDE}{display:none!important}` }).catch(() => {});
    await page.evaluate(hideOverlays).catch(() => {});
    await page.waitForTimeout(1500);
    const title = (await page.title().catch(() => "")) ?? "";
    const text = ((await page.evaluate(() => document.body?.innerText ?? "").catch(() => "")) as string).trim();
    // Embedded frames (video players, widgets) can carry the bot check while the page itself loads.
    const frames = await Promise.all(page.frames().filter((f) => f !== page.mainFrame()).map((f) => f.evaluate(() => document.body?.innerText ?? "").catch(() => "")));
    if (WALL.test(title) || CHECK.test(text) || frames.some((t) => CHECK.test(t as string)) || (text.length < 400 && WALL.test(text))) return null;
    const png = await page.screenshot({ clip: { x: 0, y: 0, ...CROP }, type: "png" });
    if (await blank(png)) return null;
    const data = await sharp(png).resize(OUT.width, OUT.height).webp({ quality: 72, effort: 6, smartSubsample: true }).toBuffer();
    return { data, url: page.url() };
  } catch (e) {
    // A dead browser fails every later capture too: stop the run instead of counting (and pruning) them as failures.
    if (!browser.isConnected()) throw e;
    return null;
  } finally {
    await ctx?.close().catch(() => {});
  }
}

const { store, errors } = loadStore();
if (errors.length) throw new Error("data/ has errors; run npm run data:check first");
mkdirSync(SHOTS_DIR, { recursive: true });
const now = today();
const queue = store.startups
  .filter((d) => d.links.website && (!only || only.includes(d.id)) && (tier === "all" || d.tier === tier || !!only))
  .filter((d) => refresh || !(manifest[d.id] && existsSync(join("public", manifest[d.id].file))))
  .slice(0, limit);
const stats = { ok: 0, failed: [] as string[] };
const browser = await chromium.launch();
let next = 0;
async function worker() {
  while (next < queue.length) {
    const d = queue[next++];
    const shot = await capture(browser, d.links.website!);
    if (!shot) {
      if (!browser.isConnected()) throw new Error(`browser disconnected at ${d.id}`);
      stats.failed.push(d.id);
      if (prune && manifest[d.id]) {
        rmSync(join("public", manifest[d.id].file), { force: true });
        delete manifest[d.id];
      }
      continue;
    }
    const file = `shots/${d.id}.webp`;
    writeFileSync(join("public", file), shot.data);
    manifest[d.id] = { file, source_url: shot.url, retrieved: now };
    if (++stats.ok % 25 === 0) {
      save();
      console.log(`${stats.ok} shots so far (${next}/${queue.length})`);
    }
  }
}
// Different sites in parallel; each startup's site is opened once.
try {
  await Promise.all(Array.from({ length: concurrency }, worker));
} finally {
  save();
  await browser.close().catch(() => {});
}
console.log(`shots: ${stats.ok} new, ${stats.failed.length} failed, ${Object.keys(manifest).length} in manifest`);
if (stats.failed.length) console.log(`failed: ${stats.failed.slice(0, 200).join(", ")}${stats.failed.length > 200 ? " …" : ""}`);
