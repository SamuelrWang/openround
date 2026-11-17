# Contributing

The data lives as plain YAML in `data/`. Anyone can correct a fact or add a startup with a pull request; every change is checked automatically and reviewed before it ships.

## Quick paths

- **Fix something on a page:** use "Suggest an edit" on the startup's page. GitHub opens its YAML file in the web editor, forks the repo for you, and turns your change into a pull request.
- **Not comfortable editing YAML:** use "Report an issue" (a correction) or "Suggest a startup" on the site, or open an issue from the templates. Include a source URL.

## Files

| Path | What | Who edits |
| --- | --- | --- |
| `data/categories.yaml` | The category list | Maintainers |
| `data/startups/<id>.yaml` | One startup: profile, links, people, rounds, programs, headcount, press, sources | Anyone, by PR |
| `data/investors/<id>.yaml` | One fund, angel, accelerator, incubator or corporate | Anyone, by PR |
| `data/roles/<id>.yaml` | Open roles from the startup's job board | Bot (`collect:roles`) |
| `data/news/<id>.yaml` | News coverage | Bot (`collect:news`); remove wrong items by PR |
| `data/leads/<id>.yaml` | Unverified findings (Form D filings) for reviewers | Bot, reviewers set `status` |
| `schemas/*.schema.json` | JSON Schema for the YAML, for editor autocomplete | Generated (`npm run data:schemas`) |
| `public/data/` | xlsx, CSV and JSON downloads | Generated on build, never committed |

Editors that support the YAML language server pick up the schema from each file's first line and flag mistakes as you type.

## Source rules

1. **Every fact cites a source.** Facts point at a key in the file's `sources:` map, and each source has `url`, `title`, `kind` and `retrieved` (the day you read it).
2. **Primary first:** the company's own announcement, then regulatory filings (SEC Form D), then reputable press, then databases. See `docs/RESEARCH.md` for the order per field.
3. **Public and checkable.** No paywalled-only, private or leaked material. Do not scrape LinkedIn, X or Instagram; reading a page and typing what you see is fine (`kind: manual`).
4. **Confidence:** `high` when the company or a filing states it; `medium` for a single press or database source, or a number you derived (say how in the source title); `low` for placeholders.
5. **Say pre or post.** Any `valuation_usd_m` on a round needs `valuation_basis`.
6. **Money is US$ millions**; dates are `YYYY-MM-DD`, `YYYY-MM` or `YYYY`.
7. **Ids never change.** The file name is the id and the URL. Pick a lower-case slug once.

## Add a startup

1. Copy an existing file in `data/startups/` to `data/startups/<new-id>.yaml` and replace every field.
2. Pick one `category` from `data/categories.yaml`; narrower areas go in `tags` (e.g. `inference` under AI Infrastructure, `dating` under Social Platforms).
3. Add any new investor as `data/investors/<id>.yaml` first; rounds list investor ids under `leads` and `investors`.
4. If the company posts jobs on Greenhouse, Lever or Ashby, set `ats` (the board token is in the job URLs). The roles bot does the rest.
5. Run `npm run data:check` and open a pull request. Use the PR template's checklist.

## Local setup

```bash
npm install
npm run data:check     # the gate: schema, references, sources
npm run dev            # site at localhost:3000 (regenerates exports and the search index first)
```

Collectors (maintainers, or scheduled jobs):

```bash
npm run collect:roles   # job boards → data/roles/
npm run collect:news    # Google News RSS → data/news/
npm run collect:formd   # SEC EDGAR full-text search → data/leads/ (set SEC_USER_AGENT)
npm run collect:yc      # YC directory → programs and team size; --import <yc-slug> --category <id> starts a new file
```

## Licenses

Data in `data/` is CC BY 4.0 (`data/LICENSE`). Code is MIT (`LICENSE`). By contributing you agree your contribution is released under those licenses.
