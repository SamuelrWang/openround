/**
 * npm run collect:formd [-- --only <startup id>]
 * Searches SEC EDGAR full-text search for Form D filings by each startup's legal_name (or name) and
 * writes matches to data/leads/<id>.yaml (kind form_d, status new). A person opens the filing, confirms
 * the issuer, copies the offering into the startup's rounds with the filing as a source, and sets the
 * lead's status. Unreviewed leads are refreshed each run; accepted and rejected ones are kept.
 *
 * SEC asks automated clients to identify themselves: set SEC_USER_AGENT="<org name> <contact email>".
 */
import type { LeadsDoc } from "../../src/data/files";
import { loadStore } from "../../src/data/store";
import { arg, getJson } from "../lib/http";
import { today, writeLeads } from "../lib/yaml";

const UA = process.env.SEC_USER_AGENT ?? "startup-tracker-research admin@example.com";
const only = arg("only");

interface Hit {
  _source: { ciks: string[]; display_names: string[]; file_date: string; form: string; adsh: string };
}

const { store, errors } = loadStore();
if (errors.length) throw new Error("data/ has errors; run npm run data:check first");
const now = today();

for (const s of store.startups) {
  if (only && s.id !== only) continue;
  const legal = (s.legal_name || s.name).replace(/[,.]?\s*(inc|llc|ltd|corp)\.?$/i, "").trim();
  const d = await getJson<{ hits: { hits: Hit[] } }>(`https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(`"${legal}"`)}&forms=D,D/A`, { userAgent: UA });
  if (!d) continue;
  const prev = store.leads.find((l) => l.startup === s.id)?.items ?? [];
  const kept = prev.filter((x) => !(x.kind === "form_d" && x.status === "new"));
  const mine = d.hits.hits.filter((h) => h._source.display_names.some((n) => n.toLowerCase().startsWith(legal.toLowerCase())));
  for (const h of mine) {
    const x = h._source;
    if (!x.ciks[0]) continue;
    const id = `formd:${x.adsh}`;
    if (kept.some((k) => k.id === id)) continue;
    kept.push({ id, kind: "form_d", title: `${x.form} filed ${x.file_date} · ${x.display_names.join("; ")}`, url: `https://www.sec.gov/Archives/edgar/data/${x.ciks[0].replace(/^0+/, "")}/${x.adsh.replace(/-/g, "")}/`, details: "Confirm the issuer, then read offering amount and date of first sale.", found: prev.find((p) => p.id === id)?.found ?? now, status: "new" });
  }
  const doc: LeadsDoc = { startup: s.id, items: kept.sort((a, b) => b.title.localeCompare(a.title)) };
  if (doc.items.length || prev.length) writeLeads(doc);
  console.log(`${s.id}: ${d.hits.hits.length} hits, ${mine.length} name matches`);
}
