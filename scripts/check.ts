/**
 * npm run data:check [-- --strict] — the gate. Fails on schema errors, broken references, bad enums, missing sources,
 * duplicate ids and Rule Zero violations. --strict also fails on unsourced gaps (no founding year, candidate
 * decisions without a source page, low-confidence profiles); it becomes the default after the cleanup pass.
 */
import { formatIssue, loadStore } from "../src/data/store";
import { checkArchive } from "./lib/archive-check";

const strict = process.argv.includes("--strict");
const { store, errors, warnings } = loadStore(process.cwd(), { strict });
if (strict) console.log("strict mode");
warnings.forEach((w) => console.warn(`warn  ${formatIssue(w)}`));
errors.forEach((e) => console.error(`error ${formatIssue(e)}`));
console.log(`${store.startups.length} startups, ${store.investors.length} investors, ${store.categories.length} categories, ${store.roles.reduce((a, r) => a + r.roles.length, 0)} roles, ${store.news.reduce((a, n) => a + n.items.length, 0)} news items`);
const archive = checkArchive();
archive.errors.forEach((e) => console.error(`error ${formatIssue(e)}`));
errors.push(...archive.errors);
console.log(`archive: ${archive.counts.startups} startups, ${archive.counts.people} people, ${archive.counts.investors} investors (schema + sources only)`);
console.log(`${errors.length} errors, ${warnings.length} warnings`);
process.exit(errors.length ? 1 : 0);
