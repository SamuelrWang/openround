/**
 * npm run stats
 * The /stats summary in the terminal: visitors, visits, time on site, pages per visit, top pages, referrers and
 * page-to-page moves for the last 24 hours, 7 days and 30 days, from the first-party analytics (src/analytics).
 * Reads SUPABASE_URL and SUPABASE_SECRET_KEY (or the legacy names) from the environment or .env.local.
 */
import { existsSync } from "node:fs";
import { duration, multiDay, summary, summaryReady, visitorsLabel, visitorsValue, WINDOWS } from "../src/analytics/server";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

if (!summaryReady()) {
  console.error("Analytics not set up: set SUPABASE_URL and SUPABASE_SECRET_KEY (README, Analytics).");
  process.exit(1);
}

const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
const pad = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s.padEnd(n));

for (const w of WINDOWS) {
  const s = await summary(w.hours);
  console.log(`\nLast ${w.label}`);
  console.log(`  ${visitorsLabel(s.hours)} ${num(visitorsValue(s))} · visits ${num(s.visits)} · page views ${num(s.pageviews)}`);
  console.log(`  Time on site: average ${duration(s.avg_time_ms)}, median ${duration(s.median_time_ms)}`);
  console.log(`  Pages per visit ${s.pages_per_visit.toFixed(1)} · visits past one page ${Math.round(s.share_moving_on * 100)}%`);
  const list = (title: string, rows: [string, string][]) => {
    if (!rows.length) return;
    console.log(`  ${title}`);
    for (const [label, value] of rows) console.log(`    ${pad(label, 60)} ${value}`);
  };
  if (multiDay(s.hours)) list("By day", s.daily.map((d) => [d.day, `${num(d.visitors)} visitors · ${num(d.visits)} visits`]));
  list("Top pages", s.top_paths.map((p) => [p.path, `${num(p.pageviews)} · ${duration(p.pageviews ? p.time_ms / p.pageviews : 0)} each`]));
  list("Referrers", s.top_referrers.map((r) => [r.referrer_host, num(r.visits)]));
  list("Moves", s.top_moves.map((m) => [`${m.from_path} → ${m.to_path}`, num(m.moves)]));
}
