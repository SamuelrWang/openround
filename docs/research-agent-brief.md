# Research agent brief: fill one category

You fill **one** category of the startup tracker, end to end, in this repository. You are given a category id (one of the `id`s in `data/categories.yaml`). Work only in `data/` and `public/logos/` through the commands below. Do not commit or push unless you are told to.

The bar is **accuracy over count**. Every fact you write must come from a page you opened, and every fact cites that page. If you are unsure, leave the field out. Never invent numbers, dates, investors, people or websites.

---

## 1. Inclusion rules

A startup goes in only if **all** of these hold:

1. **Private, independent and operating.** Not listed, not acquired, not shut down, and not under a signed agreement to be acquired. Exited companies are logged in the candidates file, not added.
2. **Founded in 2016 or later.**
3. **Builds a product.** Services firms, consultancies and agencies are excluded.
4. **At least one public source confirms a funding round.**

It also needs **at least one signal**:

| Signal | Rule | How `data:check` verifies it |
| --- | --- | --- |
| a | ≥ $5M raised, with a recognised institutional investor (a venture fund or corporate venture arm) | `total_raised_usd_m` (or the sum of round amounts) is at least 5, and some round lists an id that has a file in `data/investors/` |
| b | A top accelerator (Y Combinator, Techstars, a16z speedrun, Neo, South Park Commons, Entrepreneur First, HF0…) **and** a round raised since | A `programs` entry whose investor `type` is `accelerator` or `incubator`, plus a round dated in or after the program year |
| c | Real press coverage | A source whose `publisher` is on the list in `src/data/inclusion.ts` (TechCrunch, The Information, Bloomberg, Reuters, Financial Times, WSJ, Forbes, Fortune, Axios, CNBC, The Verge, Wired, VentureBeat, Business Insider, NYT, Sifted…). Spell the publisher exactly as it appears there |

A widely used product is **not** required.

**Target:** about 30 qualifying startups, ranked by total raised and then by recent momentum (a round in the last 12 months). Start with the most significant companies. If fewer than 30 qualify after an honest search, stop and say why.

**Category fit:** each startup has one primary `category`. Narrower areas go in `tags`. For example, inference is a tag under `ai-infrastructure`, and dating is a tag under `social-platforms`. Chips belong in `semiconductors`, not `ai-infrastructure`. Robot foundation-model labs that don't build robots belong in `foundation-models`. If a company fits another category better, log it as `rejected` with `reason: belongs in <category>`.

---

## 2. Sources, in priority order

1. The company's own announcement, blog, press page or about page.
2. The lead investor's announcement.
3. An SEC Form D filing. `npm run collect:formd -- --only <id>` writes leads to review.
4. Reputable press: TechCrunch, Reuters, Bloomberg, Fortune, Axios, FT, WSJ, The Information.
5. Databases such as Sacra, Dealroom or Crunchbase snippets. Mark these `confidence: medium`.

- **YC pages:** `https://www.ycombinator.com/companies/<slug>` is good for founders, batch, founded year and HQ.
- **Rules:**
  - Do **not** scrape LinkedIn, X or Instagram.
  - Take social links only from the company's own site (footer or header).
  - People pages hold **public professional facts only**: name, role, city, and professional profiles. Never add contact details, a home address, family details or photos.
- **Confidence:**
  - `high` when the company, the lead investor or a filing states the fact.
  - `medium` for a single press article or database, or for a figure you derived. Say how you derived it in that source's title, e.g. "(total = sum of sourced rounds)".
  - `low` only for placeholders.
- **Conflicting sources:** use the higher-priority source and mention the conflict in your final report.

---

## 3. Before you start

```bash
cat data/candidates/<category>.yaml 2>/dev/null   # already considered: do not redo
ls data/startups/                                 # existing startups (ids are file names)
ls data/investors/ data/people/                   # existing investors and people
grep -ril "^name: sequoia" data/investors/        # find an investor by name before creating one
grep -ril "^name: jane doe" data/people/          # same for people
```

- **Reuse existing ids exactly.** Create a new investor or person file only when no file names that entity. Check both `data/investors/` and `data/people/`, because an angel is a person.
- **Never overwrite or edit an existing file**, with one exception: you append to `data/candidates/<category>.yaml`.
- **Ids are lower-case slugs:**
  - Use the common name: `andreessen-horowitz` (a16z), `sequoia-capital`, `gv`, `nvidia`, `y-combinator`, `elad-gil` (a person).
  - A startup's id is its URL slug and the file name, and it never changes.
- **Investor `type`:** `vc` · `cvc` (a corporate or its venture arm) · `accelerator` · `incubator` · `studio` · `family-office` · `angel-syndicate` · `other` (asset managers, sovereign funds, banks, hedge funds). Individuals investing personally, including through a personal vehicle, are **people**, not investors.

---

## 4. File shapes

Each file starts with the schema comment, which gives editors autocomplete. Dates are `YYYY-MM-DD`, `YYYY-MM` or `YYYY`. Write a date that isn't a full day as text, e.g. `"2022"`. Money is **US$ millions**. Each fact's `source` is a key into the same file's `sources:` map. Every source needs `url`, `title`, `kind` (`company | press | registry | database | manual`) and `retrieved` (today). Add `publisher` and `published` when known.

### `data/startups/<id>.yaml` (a real file from this repo, shortened)

```yaml
# yaml-language-server: $schema=../../schemas/startup.schema.json
id: modal
name: Modal
legal_name: Modal Labs, Inc.            # optional; used for Form D search
one_liner: Serverless GPU cloud for inference, training and sandboxes   # ≤ 90 chars, plain, no marketing
description: |-
  Modal runs AI workloads on demand: developers ship code and Modal schedules it on CPUs and GPUs for inference, training, batch jobs and sandboxes, billing only for the time used.

  In October 2026 the company said it had crossed $1B in annualized run rate and had more than 200 employees across New York, San Francisco and Stockholm.
category: ai-infrastructure
tags:
  - inference
  - gpu cloud
founded: 2021                            # leave out if no source states it (check warns)
hq: New York
stage: Series D+                         # Pre-seed | Seed | Series A | Series B | Series C | Series D+ | Public | Acquired | Undisclosed
status: active                           # active only, for new additions
valuation_usd_m: 15750                   # latest post-money, only if reported
total_raised_usd_m: 1220                 # only if reported or summed from sourced rounds
links:
  website: https://modal.com             # required: the company's own site, from a page you opened
  careers: https://modal.com/careers
  x: https://x.com/modal
  linkedin: https://www.linkedin.com/company/modal-labs/
  github: https://github.com/modal-labs
ats:                                     # only if job links go to one of these boards
  type: ashby                            # greenhouse | lever | ashby
  board: modal                           # the token in jobs.ashbyhq.com/modal
news_query: "\"Modal Labs\""             # only when the name alone is ambiguous
last_verified: 2026-11-17
source: company                          # source for the profile fields above
confidence: high
people:
  - person: erik-bernhardsson            # id of a file in data/people/
    role: CEO
    founder: true
    source: series-d
    confidence: high
rounds:                                  # newest first
  - round: Series D                      # Pre-seed | Seed | Series A … Series G | Growth | Debt | Grant | Other
    date: 2026-10-14
    amount_usd_m: 750
    valuation_usd_m: 15750
    valuation_basis: post                # required whenever valuation_usd_m is set: pre | post
    leads:                               # only investors a source says led or co-led
      - accel
    investors:                           # everyone else in the round
      - kleiner-perkins
      - lux-capital
    source: series-d
    confidence: high
programs:                                # accelerators / incubators, if any
  - program: y-combinator
    batch: S20
    year: 2020
    source: yc
    confidence: high
sources:
  company:
    url: https://modal.com/company
    title: Modal — Company
    publisher: Modal
    kind: company
    retrieved: 2026-11-17
  series-d:
    url: https://modal.com/blog/1-billion-annualized-run-rate-series-d
    title: Modal crosses $1B in Annualized Run Rate and raises $750M Series D
    publisher: Modal
    kind: company
    published: 2026-10-14
    retrieved: 2026-11-17
  yc:
    url: https://www.ycombinator.com/companies/example
    title: Example — Y Combinator company page
    publisher: Y Combinator
    kind: database
    retrieved: 2026-11-17
```

Keep only the sources you cite (`data:check` warns about uncited ones). Leave `logo` out; the logo collector writes it.

### `data/people/<id>.yaml` (founders, and angels who appear in rounds)

```yaml
# yaml-language-server: $schema=../../schemas/person.schema.json
id: erik-bernhardsson
name: Erik Bernhardsson
headline: CEO, Modal                     # current role in a few words
location: New York                       # city or region only
links:
  website: https://erikbern.com
source: role
confidence: high
sources:
  role:
    url: https://modal.com/blog/1-billion-annualized-run-rate-series-d
    title: Modal crosses $1B in Annualized Run Rate and raises $750M Series D
    publisher: Modal
    kind: company
    published: 2026-10-14
    retrieved: 2026-11-17
```

`experience`, `education`, `affiliations` and `media` are optional. Add them only with a source.

### `data/investors/<id>.yaml` (a new investing organisation)

```yaml
# yaml-language-server: $schema=../../schemas/investor.schema.json
id: lux-capital
name: Lux Capital
type: vc
links:
  website: https://www.luxcapital.com    # its own site, so collect:logos can find the logo
source: first-seen
confidence: high
sources:
  first-seen:
    url: https://modal.com/blog/1-billion-annualized-run-rate-series-d
    title: Modal crosses $1B in Annualized Run Rate and raises $750M Series D
    publisher: Modal
    kind: company
    published: 2026-10-14
    retrieved: 2026-11-17
```

The first source can be the round announcement that names the investor.

### `data/candidates/<category>.yaml` (every company you considered)

```yaml
# yaml-language-server: $schema=../../schemas/candidates.schema.json
category: ai-infrastructure
updated: 2026-11-17
items:
  - name: Modal
    website: https://modal.com
    decision: included                   # included | rejected | deferred
    reason: "signal a, c: $750M Series D led by Accel; TechCrunch coverage"
    startup: modal                       # required when included
  - name: Lambda
    decision: rejected
    reason: founded 2012
  - name: Example Labs
    decision: deferred
    reason: below the top 30 by total raised
```

Typical rejection reasons:
- `founded 2014`
- `acquired by X (2026-03)`
- `listed on NYSE 2025`
- `services firm`
- `no sourced round`
- `no signal`
- `belongs in semiconductors`

Use `deferred` for companies that would qualify but fell below the cut, or that you didn't finish checking.

---

## 5. Steps

1. Read section 3's commands, and list your candidates (aim for about 45, so you can keep the best 30).
2. For each candidate, check the inclusion rules first. Log rejections in the candidates file as you go.
3. For each qualifying startup:
   - Create any missing investor and person files.
   - Write `data/startups/<id>.yaml`.
   - Add its `included` line to the candidates file.
4. Fetch the logos for the new startups and investors:
   ```bash
   npm run collect:logos                 # new files only; or: npm run collect:logos -- --only <id>
   ```
   It writes `public/logos/…` and the `logo:` block. A missing logo is fine; the site shows a monogram.
5. Validate. It must report **0 errors**:
   ```bash
   npm run data:check
   ```
   Fix every error. Review the warnings: a missing founding year means the 2016+ rule is unconfirmed, so find a source or drop the company. A startup with no founder listed should get one if a source names them.
6. Optional, if time allows: `npm run collect:roles` (startups with `ats`), `npm run collect:news`, `npm run collect:formd`. Do not hand-edit `data/roles/`, `data/news/` or `data/leads/`.

## 6. Final report (≤ 10 lines)

- How many were included, rejected and deferred, with the top rejection reasons.
- Logos found versus missing.
- `data:check` result (errors and warnings).
- Facts resting on medium-confidence sources only, and any conflicts you resolved.
- What's missing (founding years, founders, HQ) and candidates you didn't get to.
