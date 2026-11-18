# Agent brief: VERIFY (a slice of the audit worklist)

## Rule Zero — nothing from memory
You confirm facts **only** by opening a page now and reading what it says. Your own memory never confirms or contradicts anything. If you cannot open the cited page, report `unreachable`; if the page does not state the fact, report `not-stated`. Then look for a better page and report what that one says.

## Job
`npm run data:audit` writes `data/_staging/audit-<date>/worklist.json`: facts resting on a database, Wikipedia, a single snippet, an unconfirmed website, or a candidate decision without a source. You are given a slice (e.g. tasks 0–49). For each task:
1. Open the cited `source.url` (if any). Does it state the `value`?
2. Find the best available page for the fact (company announcement, lead investor post, SEC filing, reputable press — see `docs/RESEARCH.md`) and open it.
3. Write one check per task.

## Write only
`data/_staging/<run-id>/verify-<slice>.json`. Never edit `data/`. The merge step lists every check in `verify.md` and every contradiction in `conflicts.md`; a maintainer applies corrections. On a contradiction, still stage the best-sourced value (same priority as RESEARCH.md) and put the other value(s) in `notes` with URLs; merge picks one and records the rest as `alt:` lines in review. Never leave a field empty because of a conflict (Samuel ruling 2026-11-18). If you found a **better source** for a confirmed fact, also add it as an ENRICH-style fact under `startups` so the merge records it.

## Verdicts
- `confirmed` — the page states the value. Give the page and the quote.
- `contradicted` — the page states something else. Put the page's value in `correction`.
- `not-stated` — the page is reachable but silent on the fact.
- `unreachable` — the page will not load (paywall, 404, blocked).

## Output
```json
{
  "run": "verify-2026-11-21",
  "agent": "verify-slice-00",
  "job": "verify",
  "created": "2026-11-21",
  "checks": [
    {
      "target": "startups/modal.yaml#rounds[Series D 2026-10-14]",
      "verdict": "confirmed",
      "source_url": "https://modal.com/blog/1-billion-annualized-run-rate-series-d",
      "publisher": "Modal", "source_kind": "company",
      "retrieved": "2026-11-21", "confidence": "high",
      "quote": "raises $750M Series D"
    },
    {
      "target": "startups/example-co.yaml#founded",
      "verdict": "contradicted",
      "source_url": "https://example.com/about",
      "retrieved": "2026-11-21", "confidence": "high",
      "quote": "Founded in 2016",
      "correction": 2016
    }
  ],
  "startups": []
}
```
(The second check uses placeholder `example.com` values to show the shape.)

## Done when
JSON validates against `schemas/staging.schema.json`. Report in ≤ 6 lines: counts by verdict, contradictions with both values, tasks you could not finish.
