# Contributing

The data lives as plain YAML in `data/`. Anyone can correct a fact or add a startup with a pull request; every change is checked automatically and reviewed before it ships.

## Get the data

Everything in `data/` is CC BY 4.0. Ready-made exports on the live site: [`startups.xlsx`](/data/startups.xlsx), [`startups.json`](/data/startups.json), and one CSV per table at `/data/csv/<table>.csv` (e.g. [`rounds.csv`](/data/csv/rounds.csv)). An MCP server for agents is built but not live yet.

## Quick paths

- **Fix something on a page:** use "Suggest an edit" on the page. It opens a GitHub issue form with the page's current values filled in: change what's wrong, add a source URL, submit. No YAML.
- **Add a startup or report an error:** "Suggest a startup" or "Report an issue" on the site, or the issue templates. Include a source URL.
- **What happens next:** a maintainer's agent opens every source you cite. Facts it can confirm become a pull request with you as co-author (and points on the leaderboard); anything it can't gets a reply saying what source would do.

## Files

| Path | What | Who edits |
| --- | --- | --- |
| `data/categories.yaml` | The category list | Maintainers |
| `data/startups/<id>.yaml` | One startup: profile, links, people, rounds, programs, headcount, press, sources | Anyone, by PR |
| `data/investors/<id>.yaml` | One investing organisation: fund, corporate, accelerator, incubator, studio, family office, syndicate | Anyone, by PR |
| `data/people/<id>.yaml` | One person: founder, executive, angel or fund partner (one file even if they are all four) | Anyone, by PR |
| `data/roles/<id>.yaml` | Open roles from the startup's job board | Bot (`collect:roles`) |
| `data/news/<id>.yaml` | News coverage | Bot (`collect:news`); remove wrong items by PR |
| `data/leads/<id>.yaml` | Unverified findings (Form D filings) for reviewers | Bot, reviewers set `status` |
| `data/candidates/<category>.yaml` | Every company considered for a category, with decision and reason | Researchers, by PR |
| `schemas/*.schema.json` | JSON Schema for the YAML, for editor autocomplete | Generated (`npm run data:schemas`) |
| `/data/startups.xlsx`, `/data/csv/*.csv`, `/data/startups.json` | Downloads, static files written from `data/` by `npm run data:exports` | Generated, nothing to commit |

Editors that support the YAML language server pick up the schema from each file's first line and flag mistakes as you type.

## Source rules

1. **Every fact cites a source.** Facts point at a key in the file's `sources:` map, and each source has `url`, `title`, `kind` and `retrieved` (the day you read it).
2. **Primary first:** the company's own announcement, then regulatory filings (SEC Form D), then reputable press, then databases. See `docs/RESEARCH.md` for the order per field.
3. **Public and checkable.** No paywalled-only, private or leaked material. Do not scrape LinkedIn, X or Instagram; reading a page and typing what you see is fine (`kind: manual`).
4. **Confidence:** `high` when the company or a filing states it; `medium` for a single press or database source, or a number you derived (say how in the source title); `low` for placeholders.
5. **Say pre or post.** Any `valuation_usd_m` on a round needs `valuation_basis`.
6. **Money is US$ millions**; dates are `YYYY-MM-DD`, `YYYY-MM` or `YYYY`.
7. **Ids never change.** The file name is the id and the URL. Pick a lower-case slug once.

## Inclusion

The tracker covers startups people in the industry would want to follow, not every company that exists. A startup is included only if **all** of these hold:

1. **Private, independent and operating.** Companies that are acquired, listed or shut down stay in the data with `status` and `exit`, and drop out of the active tables.
2. **Founded in 2016 or later.** With no sourced founding year, a top-accelerator batch year counts (YC "Winter 2025" = 2025), stored as `founded` with `founded_basis: accelerator_batch` and the program page as its source. It never replaces a directly sourced year; a batch before 2016 means pre-2016. Failing both, the year of incorporation counts (`founded_basis: incorporation`, source = registry or SEC filing), else the year of the earliest dated public mention (`founded_basis: first_mention`, source = that page).
3. **Builds a product**, not services, consulting or an agency.
4. **At least one public source confirms a funding round**, or a top-accelerator program page lists the company (the program counts as backing).

And at least **one signal**:

- **a.** ≥ $5M raised with a recognised institutional investor (a venture fund or corporate venture arm);
- **b.** a top accelerator (Y Combinator, Techstars, a16z speedrun, Neo, South Park Commons, Entrepreneur First, HF0, Antler; the list is `TOP_ACCELERATORS` in `src/data/inclusion.ts`). No later round needed. The program goes under `programs:`, sourced to the program page; it appears as a round only when that page states the terms;
- **c.** real press coverage (TechCrunch, The Information, Bloomberg, Reuters, FT, WSJ, Forbes, Fortune, Axios, CNBC…).

A widely used product is **not** required. Entries start as `tier: discovered` and become `tracked` when the rules pass (`npm run data:programs` records accelerator programs from discovery evidence; `npm run data:promote` re-runs promotion).

`npm run data:check` enforces what it can: the founding year (missing years are flagged as warnings), at least one sourced round or top-accelerator program, at least one signal (a: raised plus an investor file; b: a top-accelerator program; c: a source whose publisher is on the outlet list in `src/data/inclusion.ts`), and `exit` details for any non-active status. Product-versus-services and independence are judged in review.

Every company considered for a category, included or not, is logged in `data/candidates/<category>.yaml` with the decision and the reason, so nobody researches the same rejection twice.

## People and privacy

People pages hold **public professional information only**: name, current role, city or region, professional profiles (LinkedIn, X, GitHub, personal site), companies, roles, education, investments, talks and press. Never add a personal email, phone number, home address, family details, photos, or anything from a private or leaked source. Pages show a monogram, never a photo.

Anyone can ask for their page to be corrected or removed with **Request removal** on the page. It opens an email to the maintainers, so the request stays private; please don't open a public issue for it. Requests are handled by email, with no fixed number of days: maintainers check that the request comes from the person and remove the person's file and their links from other files; rounds keep only the investing organisation. Removed data can remain in the repository's git history and in forks.

Founders link to startups from the startup file (`people:` with `person: <id>`); angels appear in rounds by their person id; fund roles go in the person's `affiliations:`. Portfolios, co-investors, co-founders and category mix are computed by the site, so never enter them twice.

## Add a startup

1. Copy an existing file in `data/startups/` to `data/startups/<new-id>.yaml` and replace every field.
2. Pick one `category` from `data/categories.yaml`; narrower areas go in `tags` (e.g. `inference` under AI Infrastructure, `dating` under Social Platforms).
3. Add any new investor as `data/investors/<id>.yaml` (or a person investing personally as `data/people/<id>.yaml`) first; rounds list their ids under `leads` and `investors`. Founders need a `data/people/<id>.yaml` too.
4. If the company posts jobs on Greenhouse, Lever or Ashby, set `ats` (the board token is in the job URLs). The roles bot does the rest.
5. Run `npm run data:check` and open a pull request. Use the PR template's checklist.

## Local setup

```bash
npm install
npm run data:check     # the gate: schema, references, sources
npm run dev            # site at localhost:3000; search and downloads follow data/ live
```

Collectors (maintainers, or scheduled jobs):

```bash
npm run collect:roles   # job boards → data/roles/
npm run collect:news    # Google News RSS → data/news/
npm run collect:formd   # SEC EDGAR full-text search → data/leads/ (set SEC_USER_AGENT)
npm run collect:logos   # logo from each site → public/logos/, recorded in the YAML
npm run collect:yc      # YC directory → programs and team size; --import <yc-slug> --category <id> starts a new file
```

## Licenses

Data in `data/` is CC BY 4.0 (`data/LICENSE`). Code is MIT (`LICENSE`). Logos in `public/logos/` and homepage screenshots in `public/shots/` belong to their owners and are covered by neither. By contributing you agree your contribution is released under those licenses.
