# Agent brief: DISCOVER (one category)

## Rule Zero — nothing from memory
What you remember about companies is **untrusted**: it can be wrong, lost or out of date. Every fact you write — including a website, a founding year, an acquisition, and the **reason you reject a company** — must come from a page you actually opened in this session, with its URL and today's date. If no page states it, leave it out and mark the company `deferred`. Words like "likely", "estimated", "inferred", "from memory" are forbidden; `data:check` flags them.

## Job
Find the startups worth tracking in **one category** and decide, with a source for each decision, whether each one is in. You do **not** collect funding details or people — ENRICH agents do that next.

## Write only
`data/_staging/<run-id>/discover-<category>.json` — never anything else in the repository. The merge step (`npm run data:merge -- <run-id>`) is the only writer into `data/`.

## Before you start
```bash
cat data/categories.yaml                       # pick your category id; read its label
cat data/candidates/<category>.yaml            # already considered — do not redo these
ls data/startups/                              # already tracked (file name = id)
```

## Inclusion rules (all must hold, each shown by a page)
1. Private, independent, operating — not listed, acquired, agreed to be acquired, or shut down.
2. Founded 2016 or later.
3. Builds a product (not services, consulting, agency).
4. A public page confirms a funding round.

Plus one signal: (a) ≥ $5M raised with a VC fund or corporate venture arm; (b) a top accelerator (YC, Techstars, a16z speedrun, Neo, South Park Commons, Entrepreneur First, HF0…) and a round since; (c) coverage in TechCrunch, The Information, Bloomberg, Reuters, FT, WSJ, Forbes, Fortune, Axios, CNBC, The Verge, Wired, VentureBeat, Business Insider, Sifted.

One primary category per company; narrower areas are tags. A company that belongs elsewhere is `rejected` with `reason: belongs in <category>`.

## Steps
1. Search widely (funding news, accelerator directories such as `https://www.ycombinator.com/companies`, investor portfolio pages, "top startups in <area>" lists — lists only as leads, never as the source).
2. For each candidate, open a page that proves the decision: the company site plus a funding announcement for `included`; the page showing the founding year, acquisition or listing for `rejected`.
3. Aim for ~45 candidates so the best ~30 can be included, ranked by total raised then a round in the last 12 months. Below the cut → `deferred` with the reason `below the top 30 by total raised` and a source for the amount.

## Output
```json
{
  "run": "wave2-2026-11-20",
  "agent": "discover-robotics",
  "job": "discover",
  "category": "robotics",
  "created": "2026-11-20",
  "candidates": [
    {
      "name": "Figure",
      "website": "https://www.figure.ai",
      "decision": "included",
      "reason": "signal a: $1B+ Series C led by Parkway (2025-09)",
      "source_url": "https://www.figure.ai/news/series-c",
      "source_title": "Figure Exceeds $1B in Series C Funding at $39B Post-Money Valuation",
      "publisher": "Figure",
      "source_kind": "company",
      "published": "2025-09-16",
      "retrieved": "2026-11-20",
      "confidence": "high",
      "quote": "Figure ... has exceeded $1B in committed capital in its Series C"
    },
    {
      "name": "Unitree",
      "decision": "rejected",
      "reason": "listed: STAR Market IPO opened for subscription 2026-08",
      "source_url": "https://example.com/unitree-ipo-article",
      "retrieved": "2026-11-20",
      "confidence": "medium"
    }
  ]
}
```
(The rejected entry uses a placeholder `example.com` URL to show the shape; cite the real page you opened.)
`confidence`: `high` when the company, lead investor or a filing states it; `medium` for one press article, a database or a search snippet. `quote` is the sentence that states the fact — include it whenever you can.

## Check the canaries last
`data/canaries.yaml` is Samuel's must-find list. When your list is done, run `npm run data:recall` and read it against your output: every canary in your category must appear in your candidates (included, or rejected/deferred with a sourced reason). A canary you missed means the search method has a hole — search again the way that would have found it (its funding news, its accelerator batch, its investor's portfolio page), add it, and say in your report how you found it.

## Done when
JSON validates against `schemas/staging.schema.json`. Report in ≤ 6 lines: counts by decision, top rejection reasons, canaries in your category found or missed, candidates you could not finish.
