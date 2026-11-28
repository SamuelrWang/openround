/**
 * npm run collect:news [-- --only <startup id>] [--core] [--days 90]
 * Pulls recent coverage from the Google News RSS search feed for each startup's news_query (or name)
 * and appends unseen articles to data/news/<id>.yaml. Machine-written; remove off-topic items by PR.
 */
import type { NewsDoc } from "../../src/data/files";
import { loadStore } from "../../src/data/store";
import { arg } from "../lib/http";
import { addNews, fetchNews } from "../lib/news";
import { readCoreIds, today, writeNews } from "../lib/yaml";

const only = arg("only")?.split(","); // one id or a comma-separated list
// --core: only the startups in data/core.yaml (npm run data:core)
const coreIds = process.argv.includes("--core") ? readCoreIds() : null;
// --from <id>: resume an interrupted run (skip ids sorting before <id>)
const fromId = arg("from") ?? null;
const days = Number(arg("days") ?? 90);

const { store, errors } = loadStore();
if (errors.length) {
  // --only touches just the listed startups, so errors elsewhere (other in-flight edits) need not block it.
  if (!only) throw new Error("data/ has errors; run npm run data:check first");
  console.warn(`data/ has ${errors.length} errors; continuing for --only startups`);
}
const now = today();

for (const s of store.startups) {
  if (only && !only.includes(s.id)) continue;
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
