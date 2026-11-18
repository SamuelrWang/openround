# Agent brief: ENRICH — people, socials, founded, website (batch of ~15 startups)

## Rule Zero — nothing from memory
What you remember about founders, roles, profiles and founding years is **untrusted**. Every person, role, profile link, founding year and website you write must come from a page you opened in this session, with its URL and today's date. Never construct a LinkedIn or X URL from a name; only copy one that a page links to. No source → leave it out.

## Job
For each startup in your batch (ids given to you), confirm and fill:
- **website** — the company's own site (open it).
- **founders and key executives** — name, role, founder yes/no.
- **their public profiles** — LinkedIn and X URLs, only when linked from the company's team page, the person's own site, or an announcement.
- **description** — required job of this agent: two short factual paragraphs separated by a blank line (what they build; then verifiable milestones such as launches, customers, rounds), written from the company site or press you opened, with that page as the source. No marketing words, nothing the page does not state.
- **founded** (year), **hq** (city), **one_liner**, **tags**.
- **company socials and careers page** — X, LinkedIn, GitHub, YouTube, careers URL, as linked from the company's own site.

`founder` is required on every person: `true` only when a page you opened calls them a founder or co-founder; for executives or anyone no source calls a founder, set `founder: false`.

Privacy: public professional facts only — never personal email, phone, home address, family, photos.

## Write only
`data/_staging/<run-id>/enrich-people-<batch>.json`. Never edit `data/`. `npm run data:merge -- <run-id>` merges; people are matched to existing files by LinkedIn URL, then name.

## Before you start
```bash
cat data/startups/<id>.yaml           # what is recorded already
ls data/people/ | grep <surname>      # existing person files
```

## Sources, in priority order
1. The company's own site: about, team, careers, footer.
2. The company's announcements; the person's own site.
3. YC company page (`https://www.ycombinator.com/companies/<slug>`) — founders, batch, founded, HQ.
4. Reputable press.
5. Databases and Wikipedia — `confidence: medium`, last resort.
LinkedIn and X: never scrape; only copy profile URLs linked from the pages above.

## Notes
- **Conflicts: never leave a field empty because sources disagree** (Samuel ruling 2026-11-18). Record the best-sourced value (company page > lead investor or acquirer > SEC > top-tier press > other press > database; tie → higher confidence) and put each alternative in `notes` with its URL. A snippet with a URL is fine at `confidence: medium`; nothing from memory.
- **Verify notes go in `notes`, never in `description`, `one_liner` or `quote`.** Doubts, contradictions, ownership or status questions: `"notes": [{ "text": "...", "source_url": "..." }]` on the startup or on the fact. Merge puts them in the startup's `review` list; they never show on the site.

## Output
```json
{
  "run": "wave2-2026-11-20",
  "agent": "enrich-people-03",
  "job": "enrich-people",
  "created": "2026-11-20",
  "startups": [
    {
      "id": "supabase",
      "name": "Supabase",
      "fields": {
        "description": { "value": "Supabase is a Postgres development platform: a hosted Postgres database with authentication, storage and realtime subscriptions.\n\nThe company went through Y Combinator in Summer 2020.", "source_url": "https://www.ycombinator.com/companies/supabase", "publisher": "Y Combinator", "source_kind": "database", "retrieved": "2026-11-20", "confidence": "medium" },
        "founded": { "value": 2020, "source_url": "https://www.ycombinator.com/companies/supabase", "publisher": "Y Combinator", "source_kind": "database", "retrieved": "2026-11-20", "confidence": "medium", "quote": "Founded: 2020" },
        "github": { "value": "https://github.com/supabase", "source_url": "https://supabase.com", "publisher": "Supabase", "source_kind": "company", "retrieved": "2026-11-20", "confidence": "high" }
      },
      "people": [
        {
          "name": "Paul Copplestone", "role": "CEO", "founder": true,
          "source_url": "https://www.ycombinator.com/companies/supabase", "publisher": "Y Combinator", "source_kind": "database",
          "retrieved": "2026-11-20", "confidence": "high", "quote": "Paul Copplestone, Founder, CEO"
        }
      ]
    }
  ]
}
```
Add `"linkedin"` / `"x"` objects (same shape as a field fact) only when the page you opened links the profile.

## Done when
JSON validates against `schemas/staging.schema.json`. Report in ≤ 6 lines: startups with no founder found, websites you could not confirm, facts resting on databases only.
