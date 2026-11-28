# Openround design system

One implementation for the playground (`/playground`) and every page of the tracker, so a page cannot drift from what the playground shows. Source of taste: `docs/reference/mobile-kit.webp` (a mobile kit), re-cast for a dense desktop data site.

## The rule

Pages compose `ui.tsx`, `ui-page.tsx`, `ui-data.tsx`, `ui-blocks.tsx` and `interactive.tsx`. A page imports no `src/design/*.module.css` and has no CSS module of its own (the playground's own chrome, `playground.module.css`, is the one exception). Components take no `className`; a variation is a prop added here, shown in the playground, then used.

## Scale

`--u` in `tokens.module.css` is the one unit. Every length multiplies it, so one value resizes everything and no ratio can drift. `--u: 1px` on desktop, `0.92px` under 720px.

Ratios taken from the reference (measured on the 466px "Total Points" panel):

| Ratio | Reference | Token |
| --- | --- | --- |
| Panel radius ≈ 8% of panel width | 38 / 466 | `--r-panel` 32u on a ~400u panel |
| Card / well / tile radii step down by ~¾ | 32 → 24 → 18 → 14 → 10 | `--r-card`, `--r-well`, `--r-tile`, `--r-small` |
| Panel padding ≈ radius | 40 / 38 | `.inkBody` padding `--s7` (32u) |
| Display numeral ≈ 1/6 panel width, light | 73K | `--t-display` 72u / 300, `--t-num` 44u / 300 |
| Label ≈ 1/5 of the numeral, muted | "Summary" | `--t-small` 12.5u, `--muted` |
| Controls and pills fully round | all | `--r-pill`; icon buttons are circles of control height |
| Coral foot overlaps the ink body by its own radius | | `.inkFoot` |
| Shadows soft, low-contrast; buttons never lifted | | `--shadow-card`, `--shadow-float` |
| Dividers are hairlines | | `--hair` 1u, `--line` / `--line-soft` |

## Palette (sampled)

`page #EAEAE4` · `surface #F9F9F7` · `well #EEEEE9` · `well-strong #E3E3DD` · `line #DCDCD5` · `ink #455754` (slate-green panels) · `accent #FD6960` (coral) · `primary #2A2A27` (primary pills, icons) · `text #1C1C1A` · `muted #84847E` · status fills `positive #75E45E`, `info #5ACCF3`, `negative #EDA893`. Components read the semantic names (`--ink`, `--accent`, `--well`, `--positive`…), never raw hex. Light theme is the product.

## Type

Figtree (next/font, `font.ts`): closest free match to the reference's Google-Sans-like grotesk (double-storey a, single-storey g, round o, slanted t, open 3). Tabular numerals are on for the whole scope (`tnum`; Figtree ships it).

## Components

- `ui.tsx`: Text, Stack, Row, Between, Grow, Grid, Split (`asideFirst`), Page, Divider, Prose, Button (external hrefs open a new tab; `disabled` takes the reason and shows it on hover), IconButton, XMark / LinkedInMark / GitHubMark / InstagramMark / YouTubeMark (brand marks, currentColor), Pill, Delta, StageBadge (stages and round names), PillLink, Logo (`xl` for the podium; `face` + `src` crops an avatar; a failed image falls back to the monogram), Identity, AvatarStack, SearchField, Tooltip, Skeleton, EmptyState, Kbd.
- `interactive.tsx` (client): Segmented, ChipGroup, StarToggle, SaveToggle (`md` pill Save/Saved for page heads, `sm` bookmark circle for rows; controlled or not), Pagination, DataTable (sortable, sticky header, `rowHref` (⌘/Ctrl/middle-click opens a new tab), `clip` columns; columns defined in client code), `sortRows()` (the one column comparator), Toolbar (search field plus dropdowns in one line).
- `list-state.tsx` (client): `useListState` (search, sort, page size, page and the caller's filters in the URL) and Pager (range, rows per page, pagination), shared by CategoryExplorer, InvestorExplorer and PeopleExplorer.
- `logo-image.tsx` (client): Logo's image, falling back to the monogram when the file fails to load.
- `contributors.tsx` (client): ContributorBoard (window switch, podium of three, ranked rows, empty state; scoring tooltip; `profile` links a row to /u/<handle>).
- `role-tracker.tsx` (client): RoleTracker (search + filters over paged roles; `company` adds a save toggle per row), RoleItem (one role row; `company` leads it with the company mark, `save` puts a control at its end, `closed` drops the link and reads Closed).
- `saved.tsx` (client): SaveButton (SaveToggle wired to the store in `src/saved/`). `saved-lists.tsx` (client): SavedLists (the profile's Companies · Investors · Roles, resolved by `/api/saved`: renamed slugs follow, closed roles read Closed, removed ones keep their saved name, a failed lookup reads Couldn't refresh). Both render nothing while `PROFILE_LIVE` (src/config.ts) is off.
- `tracker-table.tsx` (client): StartupTable (category pages) and PortfolioTable (investor and angel deals), both sortable with rows that open the dossier.
- `directory.tsx` (client): InvestorExplorer (`/investors`: type Segmented, "Backs" sector chips counted from rounds, picking sectors re-ranks by startups backed there) and PeopleExplorer (`/people`: role Segmented). Rows built by `src/data/directory.ts`; filters, sort, page in the URL.
- `search.tsx` (client): SearchBox (`md` in the nav, `lg` in the hero; `primary` takes the `/` and ⌘K hotkeys), grouped results with keyboard navigation, loading `/search-index.json` (a route handler built from data/).
- `ui-page.tsx`: TopNav, SectionHead, Card, CardHead, CardBar, Well, InkPanel (+ InkCenter, coral foot of three), Banded, List, ListRow (`control`: a button at the end that the row link does not swallow), ValueCol, Pop, PageHead, Crumbs, ChipLinks (`onInk`), Facts (`long` values stack and wrap), ExternalLinks (`tiles`: each link's mark above its label), SiteShot (homepage capture from `collect:shots`; none stored renders nothing), Hero (`foot` overlaps its bottom edge), Steps.
- `connect.tsx` (client): ConnectCard (coral, setup choices as Segmented `accent`, copyable snippet), CopyCode (dark monospace well with a copy button).
- `ui-data.tsx`: Figure, Sparkline, Barcode (thin-bar histogram, black → coral), DotBurst, ArcGauge, BarChart, ShareBars, LineChart, Heatmap, Treemap, Meter.
- `ui-blocks.tsx`: CompanyCard, SectorTile, LeaderRow, DateGroup, RoundTimeline, FeedItem, Compare, CategoryCard, FundingTimeline, InvestorPill, InvestorLegend, RoleTracker, ArticleList, SourceList, HeadcountView, EntityList, ExperienceList, `money()`, `month()`, `day()`, `Company` / `Round` types.

## Rules

- Eight or fewer choices are visible buttons (Segmented, ChipGroup), never a dropdown.
- Pills hug their content; nothing stretches a pill.
- A card earns its space: identity, state, the number that matters, the next action.
- No explainer paragraphs: labels and controls, few-word sublines at most.
- No elevated buttons. No stat-box rows by default (the ink panel's coral foot is the one sanctioned trio).
- Coral marks one thing per view: the peak, the latest, the selected.
