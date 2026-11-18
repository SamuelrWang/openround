/**
 * Google News RSS for one startup, shared by collect:news and data:notability. The on-topic guard: without a
 * news_query, the search needs a business word next to the quoted name, so generic names ("Sunday", "Magic")
 * stay on topic.
 */
import { createHash } from "node:crypto";
import type { NewsDoc, StartupDoc } from "../../src/data/files";
import { politeFetch } from "./http";
import { clean } from "./yaml";

function decode(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}
const tag = (xml: string, name: string) => decode(xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] ?? "");
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export type NewsItem = NewsDoc["items"][number];

/** Feed items for a startup over the last `days` (null when the feed fails). */
export async function fetchNews(s: Pick<StartupDoc, "name" | "news_query">, days: number, retrieved: string, limit = 25): Promise<{ inFeed: number; items: NewsItem[] } | null> {
  const q = `${s.news_query || `"${s.name}" (startup OR raises OR funding OR founder OR CEO OR valuation)`} when:${days}d`;
  let res: Response;
  try {
    res = await politeFetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`);
  } catch {
    return null;
  }
  if (!res.ok) return null;
  const xml = await res.text();
  const raw = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]).slice(0, limit);
  const items: NewsItem[] = [];
  for (const it of raw) {
    const url = tag(it, "link");
    const outlet = tag(it, "source");
    const headline = tag(it, "title").replace(new RegExp(`\\s+-\\s+${escape(outlet)}$`), "");
    const pub = new Date(tag(it, "pubDate"));
    if (!url || !headline || Number.isNaN(pub.getTime())) continue;
    const id = `news-${createHash("sha1").update(url).digest("hex").slice(0, 10)}`;
    items.push(clean({ id, date: pub.toISOString().slice(0, 10), headline, outlet, url, retrieved }));
  }
  return { inFeed: raw.length, items };
}

/** Adds unseen items to a news doc; returns how many were new. */
export function addNews(doc: NewsDoc, items: NewsItem[]) {
  let added = 0;
  for (const it of items) {
    if (doc.items.some((r) => r.id === it.id || r.url === it.url)) continue;
    doc.items.push(it);
    added++;
  }
  doc.items.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return added;
}
