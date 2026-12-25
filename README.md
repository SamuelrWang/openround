# Openround startup tracker

An open dataset of startups (profiles, founders, funding rounds and participants, programs, open roles, news, headcount), every fact sourced, plus the site that presents it.

- **Data:** plain YAML in `data/`, validated by `npm run data:check`. CC BY 4.0.
- **Contribute:** see [CONTRIBUTING.md](CONTRIBUTING.md). Research method: [docs/RESEARCH.md](docs/RESEARCH.md).
- **Downloads (on the live site):** `/data/startups.xlsx` (one sheet per table), `/data/startups.json` (everything, nested as in the YAML) and `/data/csv/<table>.csv` (categories, startups, people, team, investors, funds, affiliations, rounds, roundparticipants, programs, roles, news, headcount, sources, leads). Static files written by `npm run data:exports` before every build and `next dev`; there is no downloads page.

## Site mode

`SITE_MODE` in `src/config.ts` picks the version that ships. `"lite"` (the free launch site): no accounts, Save buttons, saved lists, sign-in, OAuth or billing; their pages and endpoints (`/profile`, `/connect`, `/billing`, `/oauth/*`, `/.well-known/oauth-*`, `/api/auth/*`, `/api/billing/*`, `/api/account/*`, `/api/saved`) answer 404 from `src/proxy.ts`, and privacy and terms leave out their sections. `"full"`: everything below. The full site's code stays in the repo either way.

## Analytics

First-party, no cookies, no third parties. `src/analytics/beacon.tsx` (root layout) posts each page view (path, external referrer host, `utm_source` / `utm_medium` / `utm_campaign`, a random visit id kept in `sessionStorage`, phone / tablet / desktop) and the visible time on each page to `/api/a` (`src/app/api/a/route.ts`). It skips browsers with Do Not Track or Global Privacy Control, and dev unless `NEXT_PUBLIC_ANALYTICS_DEV=1`. The route drops bots and floods (60 events a minute per IP), stores a daily visitor hash (sha256 of salt, UTC date, IP and user agent, never the IP or user agent themselves) and the country from `x-vercel-ip-country`, and always answers 204. Table, views and functions: `supabase/migrations/20261220130000_analytics.sql` (apply it to the Supabase project first).

Read it at `/stats?key=<STATS_KEY>` (404 without the key; windows 24 hours, 7 days, 30 days) or with `npm run stats`. The key travels in the URL, so it ends up in browser history and request logs: share the link carefully, and change `STATS_KEY` if it leaks. The visitor hash changes every UTC day, so "Visitors" is distinct people only for 24 hours; 7 and 30 days show visitors a day, averaged, and per day.

| Env var | Use |
| --- | --- |
| `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`) | The Supabase project; same as the paywall |
| `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) | Server-only key that calls `analytics_track` / `analytics_summary` |
| `ANALYTICS_SALT` | Long random string mixed into the visitor hash; unset = nothing is stored |
| `STATS_KEY` | Long random string that opens `/stats`; unset = `/stats` is always 404 |

Unset database or salt: the beacon still posts, the route answers 204 and stores nothing.

## MCP

Live and free on the lite site: `https://openround.samuelrwang.com/api/mcp`, no key or sign-in; the paywall below never runs in lite. The home page's connect card shows the setup lines.

Agents can query the data through a read-only [MCP](https://modelcontextprotocol.io) server at `/api/mcp` (streamable HTTP, stateless, no auth, 120 requests per minute per IP). It reads the same build-time snapshot as the pages; `data/archive/` is never served. Code: `src/app/api/mcp/route.ts` (transport, rate limit) and `src/mcp/tools.ts` (tools).

Flow: browse (`list_categories`) → filter (`list_startups`, `list_rounds`, `list_investors`, `list_roles`, `list_news`, `search`) → fetch (`get_startup`, `get_investor`, `get_person`). Lists return compact rows with stable ids and an opaque `next_cursor` (≤50 rows a page; ≤200 for roles and news); a page that would pass the cap ends early and the cursor resumes there, so paging reaches every row. Keyword filters match whole words (`match: "any"` takes synonyms). Fetches take `sections`; no answer exceeds 60,000 characters.

| Tool | Does |
| --- | --- |
| `list_categories` | Every category: id, counts (active, tracked, exited), top tags |
| `list_startups` | Startups by category, tag, stage, region/HQ, founded range, raised and valuation range, latest-round date, investor (or led by), tier, status, open roles, job function, keywords (relevance-ranked); `fields` adds columns, `sources` adds each fact's URL |
| `list_rounds` | Rounds by date range, round type, amount, investor (or led by), startup, and the company's category, tag, region/HQ or keywords; sort by date or amount |
| `list_roles` | Open jobs across startups by function, seniority hint (from the title), title keywords, location, remote, date first seen, and company stage, category, tag, region; first page adds counts by seniority and function |
| `list_news` | News and media links about startups by kind, date range, headline keywords, and company stage, category, tag, region |
| `list_investors` | Investors by type, category they back, stage, HQ, reputation tier, portfolio size, name |
| `search` | Startups, investors and people by name or keyword |
| `get_startup` | One startup; sections: profile, people, rounds, programs, roles, news, media, headcount, sources |
| `get_investor` | One investor; sections: profile, team, stats, portfolio, alumni, media, sources |
| `get_person` | One person; sections: profile, companies, experience, education, affiliations, deals, cofounders, coinvestors, media, sources |
| `how_to_contribute` | The agent contribution guide, also served at [`/contribute.md`](src/mcp/contribute-guide.ts) and as an MCP resource |

### Paid access (off until switched on)

With `MCP_PAYWALL=on`, every tool call needs an account key: 75 free calls in the first 24 hours after an account's first call, then 25 per UTC day; a monthly plan for unlimited MCP access. Without a key every request answers `401` with `WWW-Authenticate`, so MCP clients (Claude, Claude Code, Cursor, VS Code…) run MCP OAuth: discovery at `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server`, registration at `/oauth/register`, browser sign-in and consent at `/oauth/authorize` (GitHub / Google, same accounts), token at `/oauth/token`. The access token is an Openround key, one per app; `/profile` lists connected apps and can disconnect them (`src/paywall/oauth.ts`, stateless signed client ids and codes, PKCE S256, no refresh tokens). Sign in, plan, keys and billing live on `/profile` (MCP access section; `/connect` redirects there); code in `src/paywall/` (gate in `gate.ts`, Supabase / Auth / Stripe in `server.ts`), tables in the `openround` Supabase project's private `paywall` schema (migrations `mcp_paywall*`). Keys are stored as SHA-256 hashes only. Agents send the key as `Authorization: Bearer ork_…` (or `?key=`); the profile shows ready-made snippets.

Setup: Supabase dashboard → Authentication → Providers: enable GitHub and Google, and add `<site>/api/auth/callback` to the redirect URLs. Stripe: a monthly recurring price and a webhook to `<site>/api/billing/webhook` for `customer.subscription.created/updated/deleted`. Billing is our own page, `/billing` (Payment Element for the card; upgrade, cancel at period end, resume, replace card, invoices; no hosted Checkout or portal). Env: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, optional `PAYWALL_SESSION_SECRET`, then `MCP_PAYWALL=on`. Tests: `npm run test:paywall`.

Money is US$ millions, missing fields are unknown, and every fact carries its source URL. The public endpoint comes from `SITE_URL` in `src/config.ts` (override with `NEXT_PUBLIC_SITE_URL`); replace `https://openround.example` below with it, or `http://localhost:3000` in dev.

```bash
claude mcp add --transport http openround https://openround.example/api/mcp
```

Cursor (`.cursor/mcp.json`) and other clients that take a URL:

```json
{ "mcpServers": { "openround": { "url": "https://openround.example/api/mcp" } } }
```

Claude Desktop (through the `mcp-remote` bridge):

```json
{ "mcpServers": { "openround": { "command": "npx", "args": ["-y", "mcp-remote", "https://openround.example/api/mcp"] } } }
```

Raw JSON-RPC:

```bash
curl -s -X POST http://localhost:3000/api/mcp -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search","arguments":{"query":"anthropic","limit":3}}}'
```

`npm run test:mcp` calls every tool against the real data and checks the shape of each answer.

## Layout

```
data/                 source of truth (YAML), one file per startup / investor
  categories.yaml
  startups/<id>.yaml  hand-edited by PR
  investors/<id>.yaml funds, corporates, accelerators, studios…
  people/<id>.yaml    founders, executives, angels, partners
  roles/ news/ leads/ machine-written by scripts/collect/
schemas/              JSON Schema generated from src/data/files.ts
scripts/              check, export, collectors
src/data/             schemas (zod), loader, view models, export tables
src/design/           design system; src/app/playground shows every component
src/app/(site)/       /, /c/[category], /s/[startup], /investors, /investors/[investor], /people, /people/[person],
                      /contribute, /profile, /privacy, /terms
src/app/api/mcp/      MCP endpoint; tools in src/mcp/
```

## Commands

```bash
npm run data:check     # gate: schema, cross-references, sources
npm run dev            # next dev; pages and search re-read data/; re-run data:exports for downloads
npm run build          # data:check, snapshot and exports, then next build (bad data fails the build)
npm run data:exports   # rewrite the static downloads in public/data/
npm run data:schemas   # rewrite schemas/ after changing src/data/files.ts
npm test               # unit tests
npm run test:mcp       # call every MCP tool against data/
npm run test:paywall   # MCP paywall gate, sessions, Stripe signatures (no network)
npm run collect:roles | collect:news | collect:formd | collect:yc | collect:logos | collect:shots
```

CI (`.github/workflows/`) runs the data check, schema check and build on every pull request, plus typecheck (`npx next typegen && npx tsc --noEmit`), `npx eslint .` and the three test commands. None of it needs secrets.

The GitHub repository URL used by "Suggest an edit" and "Report an issue" is set in `src/config.ts`.

Code: MIT. Data: CC BY 4.0. Logos in `public/logos/` (collected by `npm run collect:logos` from each company's own site) are trademarks of their owners, used only to identify them, and are not covered by either licence. The same goes for the homepage screenshots in `public/shots/` (`npm run collect:shots`).
