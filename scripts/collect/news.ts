/**
 * npm run collect:news [-- --only <startup id>] [--core] [--days 90]
 * Pulls recent coverage from the Google News RSS search feed for each startup's news_query (or name)
 * and appends unseen articles to data/news/<id>.yaml. Machine-written; remove off-topic items by PR.
 */
import { readFileSync } from "node:fs";
import type { NewsDoc } from "../../src/data/files";
import { loadStore } from "../../src/data/store";
import { arg } from "../lib/http";
import { addNews, fetchNews } from "../lib/news";
import { today, writeNews } from "../lib/yaml";

const only = arg("only");
// --core: only the startups in data/core.yaml (npm run data:core)
const coreIds = process.argv.includes("--core") ? new Set(readFileSync("data/core.yaml", "utf8").match(/^    - (\S+)$/gm)?.map((l) => l.trim().slice(2)) ?? []) : null;
// --from <id>: resume an interrupted run (skip ids sorting before <id>)
const fromId = process.argv.includes("--from") ? process.argv[process.argv.indexOf("--from") + 1] : null;
const days = Number(arg("days") ?? 90);

const { store, errors } = loadStore();
if (errors.length) throw new Error("data/ has errors; run npm run data:check first");
const now = today();

for (const s of store.startups) {
  if (only && s.id !== only) continue;
  if (coreIds && !coreIds.has(s.id)) continue;
  if (fromId && s.id < fromId) continue;
  const feed = await fetchNews(s, days, now);
  if (!feed) {
    console.warn(`${s.id}: feed failed`);
    continue;
  }
  const doc: NewsDoc = store.news.find((n) => n.startup === s.id) ?? { startup: s.id, checked: now, items: [] };
  const added = addNews(doc, feed.items);
  doc.checked = now;
  writeNews(doc);
  console.log(`${s.id}: ${feed.inFeed} in feed, ${added} new`);
}
