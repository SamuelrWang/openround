/**
 * npm run data:unarchive <startup id> [<id>…]
 * Brings an archived startup back to data/startups/ (as discovered, unchanged) with its news / roles / leads,
 * logo and archived people. Use when data:notability reports it now qualifies. Redirects dropped at archive
 * time are not restored (git history has them).
 */
import { unarchiveStartup } from "./lib/archive";

const ids = process.argv.slice(2).filter((a) => !a.startsWith("-"));
if (!ids.length) {
  console.error("usage: npm run data:unarchive <startup id> [<id>…]");
  process.exit(1);
}
for (const id of ids) {
  const people = unarchiveStartup(id);
  console.log(`${id}: restored${people.length ? `, people ${people.join(", ")}` : ""}`);
}
