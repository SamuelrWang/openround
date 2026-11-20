/**
 * Homepage captures written by `npm run collect:shots`: public/shots/<id>.webp plus the manifest
 * public/shots/index.json (page captured, date). Re-read when the manifest changes, so a dev server
 * picks up a new run. A missing manifest or file means no shot.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export type Shot = { src: string; sourceUrl: string; retrieved: string };
type Entry = { file: string; source_url: string; retrieved: string };

const MANIFEST = join(process.cwd(), "public", "shots", "index.json");
let cache: { mtime: number; entries: Record<string, Entry> } | null = null;

function entries(): Record<string, Entry> {
  if (!existsSync(MANIFEST)) return {};
  const mtime = statSync(MANIFEST).mtimeMs;
  if (cache?.mtime !== mtime) {
    try {
      cache = { mtime, entries: JSON.parse(readFileSync(MANIFEST, "utf8")) };
    } catch {
      cache = { mtime, entries: {} };
    }
  }
  return cache.entries;
}

export function shotOf(slug: string): Shot | null {
  const e = entries()[slug];
  // Production servers have no public/ on disk (the CDN serves it), so the manifest is trusted there.
  if (!e || !/^shots\/[a-z0-9-]+\.webp$/.test(e.file) || (process.env.NODE_ENV !== "production" && !existsSync(join(process.cwd(), "public", e.file)))) return null;
  return { src: `/${e.file}`, sourceUrl: e.source_url, retrieved: e.retrieved };
}
