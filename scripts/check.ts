/** npm run data:check — the gate. Fails on schema errors, broken references, bad enums, missing sources, duplicate ids. */
import { formatIssue, loadStore } from "../src/data/store";

const { store, errors, warnings } = loadStore();
warnings.forEach((w) => console.warn(`warn  ${formatIssue(w)}`));
errors.forEach((e) => console.error(`error ${formatIssue(e)}`));
console.log(`${store.startups.length} startups, ${store.investors.length} investors, ${store.categories.length} categories, ${store.roles.reduce((a, r) => a + r.roles.length, 0)} roles, ${store.news.reduce((a, n) => a + n.items.length, 0)} news items`);
console.log(`${errors.length} errors, ${warnings.length} warnings`);
process.exit(errors.length ? 1 : 0);
