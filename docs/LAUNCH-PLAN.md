# Launch plan + project state

Read this with AGENTS.md. AGENTS.md = rules. This file = where we are, what is next, what Samuel decided.

## Goal (Samuel, 2026-11-18)
Open source fast. Do not wait for every company to be enriched. Ship a baseline over the **primary** startups in every category: the ones people will search for. The long tail ships as `discovered`, and agents and contributors enrich it after launch.

## Decisions on record (Samuel)
- Source of truth = YAML in git. Open data. Contributions come as PRs. Excel/CSV/JSON are generated exports.
- Rule Zero: nothing from memory. Every fact has a URL.
- Conflicting sources → pick the best-ranked source and put the alternative in `review` (`alt:`). Never leave a field empty because sources disagree.
- Inclusion: founded ≥2016, private, independent, a product company, plus a signal. YC or another top-accelerator batch counts as the founding year, and accelerator backing alone qualifies.
- Known cut: YC-only companies with a team under 10 and no other signal → `data/archive/startups/` (2,425 archived). No news-count rule ("too much").
- 500 Global: drop companies whose only source is 500 Global (1,383 cut, kept in `data/_staging/discovery2/pf-0.500global-cut.json`).
- Firms are tiered before any portfolio sweep. Tier 1 = short editorial rankings only (`data/firm-rankings.yaml`). Tier 2 = ≥3 leads, ≥8 rounds, or a sourced fund ≥$100M. Tier 3 = everything else; new tier-3 firms go to `data/archive/firms.json`.
- Research agents = Sonnet. Code and design = Opus. The main session merges and commits by path.
- Core list (`data/core.yaml`, `npm run data:core`): pre-2016 startups found during core enrichment stay in core (Samuel 2026-11-18, 138 at the time).
- Geography: keep as is. Don't chase non-US/EU sources yet.
- Deeper non-YC sweeps: not yet.

## State (2026-11-18)
- On site: 5,911 startups (2,058 tracked, the rest discovered). Archive: 2,425 startups, 633 people, 12,628 tier-3 firms.
- Enrichment done: Foundation Models (2 passes, 84 labs, 71 tracked), AI Infrastructure, Semiconductors, Quantum, Developer Tools b000–b032 + c000–c002, plus funding only for c003–c004.
- Enrichment paused. Remaining queue: `scratchpad/enrich/*.cNNN` lists (343 batches, built after the archive). They live in session scratch, so rebuild them from `data/startups` if they're gone.
- Firms: 2,036 investor files. 300 tier 1, 96 tier 2. 866 have logos (158 of those are low-res Google fallbacks: Accel, Benchmark, TCV…). A website-finder for the 1,012 without a website was in flight.
- Portfolio sweep of 359 tier 1–2 firms → `data/_staging/discovery2/pf-*.json` (~4,250 raw before dedupe). It has NOT been cleaned or merged yet. Run it through cleanup (dedupe → fetch homepage → classify → Wikidata → known rule) before it goes onto the site.
- Verify queue: `data/_staging/verify-queue.md` (Cursor→SpaceX, OpenRouter→Stripe, Gravity site mismatch, Irreducible shutdown, Hugging Face/Nvidia claim…).

## Launch plan
1. **Primary set.** Per category, rank by tier 1–2 firm backing, a sourced round ≥$5M, ranking or news presence, and total raised. Roughly 30–60 per category, more for Enterprise Software and Fintech: about 1,000 total. Show Samuel the per-category counts before enriching.
2. **Baseline the primary set.** Description, founders, founding year, website, socials, latest round, total raised, logo. Same pipeline as before (enrich-funding and enrich-people briefs, merge, commit per batch).
3. **Clean known errors.** Work through the verify queue first, so first impressions are right.
4. **Ship.** Public GitHub repo, deploy (Vercel), CI `data:check` on PRs, README, CONTRIBUTING, licences (data CC BY 4.0, code MIT, logos excluded).
5. **After launch.** Clean and merge the portfolio-sweep companies as `discovered`; enrich the long tail; put collectors (roles, news, logos) on a schedule.
6. **MCP server.** Lets people search the data from their agents. Plan below.

## Open decisions (ask Samuel, never guess)
- Site name and domain ("Atlas" is a placeholder in `src/config.ts`).
- GitHub owner and repo name (personal account or a new org). Never create the repo or push without a yes.
- The "removal within 30 days" promise in CONTRIBUTING: the agent wrote it and Samuel hasn't confirmed.
- Scheduled collectors as a GitHub Action that opens PRs?
- SEC contact email (`SEC_USER_AGENT`).

## MCP plan (proposed, not yet approved)
- No database is needed for v1. The MCP server is a route on the same Next.js deployment (`/api/mcp`, streamable HTTP). It reads the same build-time data snapshot the site uses. About 6k startups fit in memory.
- Tools: `search` (startups, investors, people), `get_startup`, `list_category` (filters: stage, region, tier), `get_investor` (portfolio), `get_person`, `recent_rounds`.
- Read-only. No auth needed for public data. Rate-limit per IP.
- Supabase (or any Postgres) only becomes worth it later, as a read replica synced from git by CI, if we need user accounts or watchlists, frequent collector writes, or semantic/vector search. Git stays the source of truth either way.
