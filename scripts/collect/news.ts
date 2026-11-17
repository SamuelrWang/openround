/**
 * npm run collect:news [-- --only <startup id>] [--days 90]
 * Pulls recent coverage from the Google News RSS search feed for each startup's news_query (or name)
 * and appends unseen articles to data/news/<id>.yaml. Machine-written; remove off-topic items by PR.
 */
import { createHash } from "node:crypto";
import type { NewsDoc } from "../../src/data/files";
import { loadStore } from "../../src/data/store";
import { arg, politeFetch } from "../lib/http";
import { clean, today, writeNews } from "../lib/yaml";

const PER_STARTUP = 25;
const only = arg("only");
const days = Number(arg("days") ?? 90);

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

const { store, errors } = loadStore();
if (errors.length) throw new Error("data/ has errors; run npm run data:check first");
const now = today();

for (const s of store.startups) {
  if (only && s.id !== only) continue;
  // Without a news_query, require a business word next to the name so generic names ("Sunday", "Magic") stay on topic.
  const q = `${s.news_query || `"${s.name}" (startup OR raises OR funding OR founder OR CEO OR valuation)`} when:${days}d`;
  const res = await politeFetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`);
  if (!res.ok) {
    console.warn(`${s.id}: feed ${res.status}`);
    continue;
  }
  const xml = await res.text();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]).slice(0, PER_STARTUP);
  const doc: NewsDoc = store.news.find((n) => n.startup === s.id) ?? { startup: s.id, checked: now, items: [] };
  let added = 0;
  for (const it of items) {
    const url = tag(it, "link");
    const outlet = tag(it, "source");
    const headline = tag(it, "title").replace(new RegExp(`\\s+-\\s+${escape(outlet)}$`), "");
    const pub = new Date(tag(it, "pubDate"));
    if (!url || !headline || Number.isNaN(pub.getTime())) continue;
    const id = `news-${createHash("sha1").update(url).digest("hex").slice(0, 10)}`;
    if (doc.items.some((r) => r.id === id || r.url === url)) continue;
    doc.items.push(clean({ id, date: pub.toISOString().slice(0, 10), headline, outlet, url, retrieved: now }));
    added++;
  }
  doc.checked = now;
  doc.items.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  writeNews(doc);
  console.log(`${s.id}: ${items.length} in feed, ${added} new`);
}
