# Research methodology

How every fact in `data/` is found, checked and kept fresh. The YAML files are the source of truth; the site and the downloads (xlsx, CSV, JSON) are built from them. Contribution mechanics are in `CONTRIBUTING.md`.

## Principles

1. **Every fact has a source and a date.** Facts in `data/startups/*.yaml` and `data/investors/*.yaml` (profile, people, rounds and their investors, programs, headcount) carry `source:` → a key in the same file's `sources:` map with `url`, `kind` and `retrieved`. Roles, news, press and leads carry their own `url` and date.
2. **Primary before secondary.** The company's own announcement beats a regulator filing, which beats the press, which beats a database. Use the highest-priority source that states the fact.
3. **Confidence is explicit.** `high`: stated by the company or a filing. `medium`: one reputable outlet or database, or a figure derived from sourced numbers (say so in the row's source). `low`: placeholder awaiting research (for example a YC import's stage).
4. **Disagreements: pick one, record the rest** (Samuel ruling 2026-11-18). If sources conflict (e.g. $80M vs $87M), keep the higher-priority source's value (tie → higher confidence → the value already in the file); the others go to the startup's `review` as `alt:` lines with their URL. Never leave a field empty because of a conflict.
5. **No scraping of LinkedIn, X, Instagram or other logged-in sites.** Their terms forbid it. Read them by hand and type what you see, citing the page with `kind = manual`.
6. **Polite collectors.** Public, documented endpoints only; one generic user agent; at least 1.2 s between requests per host; back off on 429/5xx.

## Sources by field, in priority order

| Field | Sources (in order) | How to verify |
| --- | --- | --- |
| Name, one-liner, description | Company site (home, about, blog) · YC company page · reputable press | One-liner in our words, ≤ 60 characters, no marketing claims. Description states what they build and verifiable milestones only. |
| Primary category, tags | Our judgement from the description | One `category` from `data/categories.yaml`; tags are lower-case, narrower areas (e.g. `inference` under AI Infrastructure, `dating` under Social Platforms). |
| Founded, HQ | Company about page · YC page · SEC filing (state of incorporation, address) · press | Two sources agree, or one primary. |
| Founders, executives, roles | Company team/about page · announcement posts · YC page · press | Name and title as the company writes them. LinkedIn by hand only. |
| Rounds (type, date, amount, valuation) | Company announcement · SEC Form D (`collect:formd`) · lead investor's post · press (TechCrunch, Fortune, Reuters, Bloomberg) · databases (Sacra, Dealroom) | Record `valuation_basis` (pre/post) exactly as stated. Date = announcement date unless only the month or year is known (`YYYY-MM`, `YYYY`). Form D gives amount sold and date of first sale; match the issuer name and CIK before use. |
| Participants, leads | Company announcement · lead investor's post · Form D (related persons) · press | List an investor under `leads` only when a source says led or co-led; everyone else under `investors`. |
| Investor type | Investor's own site | Organisations go in `data/investors/`: `vc` · `cvc` (corporate or its venture arm) · `accelerator` · `incubator` · `studio` · `family-office` · `angel-syndicate` · `other` (asset managers, sovereign funds, banks). Individuals investing personally, including through a personal vehicle, are people in `data/people/`. |
| Person profile | Person's own site · company team page · reputable press · Wikipedia (medium) | Public professional facts only; city, not address. Experience lists untracked companies; tracked ones come from startup files. |
| Investor profile (HQ, founded, AUM, funds, thesis, team) | Firm's own site · fund announcements · SEC Form ADV / Form D for fund sizes | Thesis as the firm states it; the site computes actual mix, portfolio, co-investors and activity from rounds. |
| Program terms, batches | Program's own deal and apply pages | Quote terms as written; note the next deadline with its source. |
| Programs | Accelerator directory (YC via `collect:yc`, Techstars, a16z speedrun, etc.) · company announcement | Batch code as the program writes it (S20, W24). |
| Open roles | Public job-board APIs (`collect:roles` → `data/roles/`): Greenhouse, Lever, Ashby, Workable, Rippling, Gem, BambooHR, Breezy, Recruitee, Personio, SmartRecruiters, Freshteam, Dover, Workday (readers in `scripts/lib/ats.ts`) · boards embedded in a careers page, found by rendering it in headless Chromium (links + the board API calls the page makes) · own careers pages with no readable board: Claude Haiku extracts roles from the rendered page (`scripts/lib/careers-page.ts`; without an API key `--stage-pages` + agents per `docs/agents/extract-roles.md` + `--ingest`) | `ats: {type, board}` is set automatically when a board is found. Page roles keep board `page:<url>` and are kept only with their own posting link on the company's site or a job-board host that answers. Roles that vanish become `closed`; never deleted. |
| News | Google News RSS search (`collect:news` → `data/news/`) | Set `news_query` when the name is ambiguous (e.g. `"Figure AI"`). Remove off-topic items by PR. |
| Press / media | Company blog and press page · podcasts · long-form features | Hand-curated under `press:` in the startup file. `type`: `press` (company's own), `feature`, `podcast`, `video`. |
| Headcount | Company statements · YC team size (`collect:yc`) · press · LinkedIn employee count entered by hand | One `headcount:` entry per reading with its date; never overwrite history. |
| Website, socials, careers | Company site footer and header | Only links the company itself publishes. |

## Workflow for a new startup

1. Search the company's site, blog and press page. Add each document you use to the file's `sources:` with today's `retrieved` date.
2. Write `data/startups/<id>.yaml` (copy an existing one): profile, `links`, `people`, then `last_verified`.
3. Build the round history: company posts first, then press, then databases. Create `data/investors/<id>.yaml` for any new investor before listing it in a round.
4. Run `npm run collect:yc` (programs, team size), `collect:formd` (writes leads to review), `collect:roles` (after setting `ats`) and `collect:news`.
5. Review `data/leads/<id>.yaml`: open each filing, copy confirmed facts into the startup file with the filing as a source, then set `status: accepted` or `rejected`.
6. `npm run data:check`, then open a pull request.

## Research pipeline (Rule Zero: nothing from memory)

Every fact comes from a page opened online, with its URL and retrieved date; model memory is never a source. Agents write only staging files (`data/_staging/<run-id>/*.json`, format `src/data/staging.ts`, schema `schemas/staging.schema.json`); one command merges them.

| Stage | Who | Brief | Output |
| --- | --- | --- | --- |
| 1. Discover | LLM agent with web search, one per category | `docs/agents/discover.md` | candidates with a sourced decision each |
| 2. Enrich | LLM agents with web search, ~15 startups per batch, split by job | `docs/agents/enrich-funding.md`, `docs/agents/enrich-people.md` | facts with `{value, source_url, retrieved, confidence, quote}` |
| 3. Scripts | collectors, structured sources only | — | roles (ATS APIs), news (RSS), logos, Form D leads, YC programs |
| 4. Verify | LLM agents re-opening sources | `docs/agents/verify.md` | confirmed / contradicted / not-stated / unreachable per fact |

- `npm run data:merge -- <run-id>`: validates staging, dedupes investors (domain, then name) and people (LinkedIn, then name), inserts only missing facts into YAML without reformatting, replaces a differing value only when the run's source is strictly better (`scripts/lib/pick.ts`); the losing value goes to review as an `alt:` line. Single writer, so parallel agents never race.
- `npm run data:recall`: share of `data/canaries.yaml` (Samuel's must-find list) that is tracked or appears in discovery output (`data/_staging/discovery/*.json`), matched by name or domain. `data:merge` prints it too, and turns discovery lists into `enrich-queue.json`, keeping every entry (those with `site_check: failed` are flagged `needs_site_check`, never dropped).
- `npm run data:audit`: worklist of facts that rest on databases, Wikipedia, snippets, unconfirmed websites or unsourced candidate decisions, for Verify agents.
- `npm run data:check -- --strict`: also fails on unsourced gaps (no founding year, candidate decisions without a page, low-confidence profiles, wording like "inferred"). It becomes the default after the cleanup pass.

## Refresh cadence

| What | How | How often |
| --- | --- | --- |
| Roles | `npm run collect:roles` | Daily |
| News | `npm run collect:news` | Daily |
| Form D leads | `npm run collect:formd` | Weekly |
| YC programs, team size | `npm run collect:yc` | Monthly |
| Logos | `npm run collect:logos` (new files only; `--refresh` to redo) | On import, then yearly |
| Rounds, valuation, people | Manual pass per startup | Monthly, and on any funding news |
| Headcount by hand | Manual reading | Quarterly |
| Whole file | Re-verify, bump `last_verified` | Every 6 months at least |

## Pilot (2026-11-17)

Supabase (Developer Tools), Modal (AI Infrastructure) and Figure (Robotics) were researched end to end: company announcements for the latest rounds, Fortune/TechCrunch/Built In/Dealroom/Sacra for earlier ones, YC for Supabase's program and team size, then all four collectors. Gaps left as found:

- Supabase Series A–D participants beyond the leads, and Series A–C themselves, are not yet recorded; the three Form D leads in `data/leads/supabase.yaml` should fill them.
- Figure's Series A lead is unstated in the source used; Figure's Form D lead needs review.
- Modal's seed and Series A come from a database (medium) and need a primary source.
- Total raised for Figure is a sum of sourced rounds; for Supabase it adds 2026 rounds to Fortune's "about $500 million".
