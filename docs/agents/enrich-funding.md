# Agent brief: ENRICH — funding and investors (batch of ~15 startups)

## Rule Zero — nothing from memory
Your memory of rounds, amounts, valuations and investors is **untrusted**. Every round and every investor you write must come from a page you opened in this session, with its URL and today's date. If no page states an amount, leave `amount_usd_m` out. Never estimate, sum unreported figures silently, or "fill in" a likely lead. Words like "likely", "estimated", "inferred", "from memory" are forbidden.

## Job
For each startup in your batch (ids given to you), find its funding history (the site derives `stage` from the latest round, so never state it separately): every round with date, amount, valuation and who led and joined; plus `total_raised_usd_m`, `valuation_usd_m`, `stage`, `founded` and the company website when a page states them.

## Write only
`data/_staging/<run-id>/enrich-funding-<batch>.json`. Never edit `data/`. `npm run data:merge -- <run-id>` merges, dedupes investors and reports conflicts.

## Before you start
```bash
cat data/startups/<id>.yaml        # what is already recorded: add what is missing, re-source what is weak
cat schemas/staging.schema.json    # the exact output shape
```
Investors are matched to existing files by website domain, then name, at merge time — always give the investor's name exactly as the source writes it, plus `website` when you saw it.

## Sources, in priority order
1. The company's own announcement (blog, newsroom).
2. The lead investor's announcement.
3. SEC Form D (`https://efts.sec.gov/LATEST/search-index?q="<legal name>"&forms=D`) — amount sold and date of first sale.
4. Reputable press: TechCrunch, Reuters, Bloomberg, Fortune, Axios, FT, WSJ, The Information.
5. Databases (Crunchbase, Dealroom, Sacra, PitchBook snippets) — `confidence: medium`, use only when nothing above states the fact.

## Rules
- One round = one fact with one source. `round`: Pre-seed, Seed, Series A … Series G, Growth, Debt, Grant, Other (when the series is not stated).
- `date`: the announcement date; `YYYY-MM` or `YYYY` when only that is stated.
- Money in **US$ millions**. Convert other currencies only if the page gives the USD figure.
- `valuation_usd_m` needs `valuation_basis` (`pre` or `post`) exactly as the page says.
- `leads` only when the page says "led" or "co-led". Everyone else in `investors`.
- Investor `kind`: `org` (fund, corporate, accelerator…, with `type`: vc · cvc · accelerator · incubator · studio · family-office · angel-syndicate · other) or `person` (an individual investing personally, even through a personal vehicle).
- `total_raised_usd_m` only when a page states the total.
- **Conflicts: never leave a field empty because sources disagree** (Samuel ruling 2026-11-18). Record the best-sourced value (company page > lead investor or acquirer > SEC > top-tier press > other press > database; tie → higher confidence) and put each alternative in `notes` with its URL. A snippet with a URL is fine at `confidence: medium`; nothing from memory.
- **Verify notes go in `notes`, never in `description`, `one_liner` or `quote`.** Doubts, contradictions, ownership or status questions: `"notes": [{ "text": "...", "source_url": "..." }]` on the startup or on the fact. Merge puts them in the startup's `review` list; they never show on the site.

## Output
```json
{
  "run": "wave2-2026-11-20",
  "agent": "enrich-funding-03",
  "job": "enrich-funding",
  "created": "2026-11-20",
  "startups": [
    {
      "id": "modal",
      "name": "Modal",
      "fields": {
        "valuation_usd_m": { "value": 15750, "source_url": "https://modal.com/blog/1-billion-annualized-run-rate-series-d", "publisher": "Modal", "source_kind": "company", "published": "2026-10-14", "retrieved": "2026-11-20", "confidence": "high", "quote": "at a $15.75B post-money valuation" }
      },
      "rounds": [
        {
          "round": "Series D", "date": "2026-10-14", "amount_usd_m": 750, "valuation_usd_m": 15750, "valuation_basis": "post",
          "leads": [{ "name": "Accel", "kind": "org", "type": "vc", "website": "https://www.accel.com" }],
          "investors": [{ "name": "Kleiner Perkins", "kind": "org", "type": "vc" }],
          "source_url": "https://modal.com/blog/1-billion-annualized-run-rate-series-d",
          "source_title": "Modal crosses $1B in Annualized Run Rate and raises $750M Series D",
          "publisher": "Modal", "source_kind": "company", "published": "2026-10-14",
          "retrieved": "2026-11-20", "confidence": "high",
          "quote": "raises $750M Series D led by Accel"
        }
      ]
    }
  ]
}
```

## Done when
JSON validates against `schemas/staging.schema.json`. Report in ≤ 6 lines: rounds found per startup, facts resting on databases only, conflicts you saw between sources (list both URLs).
