# Openround design system

One implementation for the playground (`/playground`) and every page of the tracker, so a page cannot drift from what the playground shows. Source of taste: `docs/reference/mobile-kit.webp` (a mobile kit), re-cast for a dense desktop data site.

## The rule

Pages compose `ui.tsx`, `ui-page.tsx`, `ui-data.tsx`, `ui-blocks.tsx` and `interactive.tsx`. A page imports no `src/design/*.module.css` and has no CSS module of its own (the playground's own chrome, `playground.module.css`, is the one exception). Components take no `className`; a variation is a prop added here, shown in the playground, then used.

## Scale

`--u` in `tokens.module.css` is the one unit. Every length multiplies it, so one value resizes everything and no ratio can drift. `--u: 1px` on desktop, `0.92px` under 720px.

Phones (under 720px) also floor the two smallest sizes (`--t-micro` 11px, `--t-small` 12.5px), and `--tab-bar` is the room the tab bar takes at the bottom. Touch screens (`pointer: coarse`) give small controls a 44px tap area with an invisible `::after`, so nothing grows (link pills pad their link box, wrapped chip rows open their line gaps, a linked Identity takes taps across its block); `hover: none` drops the key hints (⌘K, /). `hidePhone` / `phoneOnly` (base) swap a piece of text on phones. Chip rows (`strip`, ToggleChips filters), link tiles and Segmented controls / TabLinks stay on one line on phones and scroll sideways, the right edge fading while more lies beyond; a CardHead's `end` drops under its title when they don't fit.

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

- `ui.tsx`: Text, Stack, Row, Between, Grow, Grid (`phone={2}`: two compact columns on phones; `phone="strip"`: one sideways-scrolling row of cards), Split (main column, then rail; stacked on phones main first; `lead` tops the rail and goes above the main column on phones; `asideFirst` for short rails), Page, Divider, Prose, Button (external hrefs open a new tab; `disabled` takes the reason and shows it on hover; `stay` keeps the scroll position on an in-site link), IconButton, XMark / LinkedInMark / GitHubMark / InstagramMark / YouTubeMark (brand marks, currentColor), Pill, Delta, StageBadge (stages and round names; "Other" renders nothing), PillLink (the link wraps the pill, so the tap area can outgrow its clipping), Logo (`xl` for the podium; `face` + `src` crops an avatar; a failed image falls back to the monogram), Identity, AvatarStack, SearchField, Tooltip, Skeleton, EmptyState, Kbd.
- `interactive.tsx` (client): Segmented, ChipGroup, StarToggle, SaveToggle (`md` pill Save/Saved for page heads, `sm` bookmark circle for rows; controlled or not), Pagination, DataTable (sortable, sticky header, `rowHref` (⌘/Ctrl/middle-click opens a new tab), `clip` columns; columns defined in client code; on phones a list: sort chips, each row its first cell, then `phone: "line"` cells, then the rest on one line with numbers after their label, `phone: "hide"` columns left out), CellBlank (a cell's "—" or "Undisclosed": faint, and dropped from the phone row), `sortRows()` (column comparator over `orderRows()`), Toolbar (search field plus dropdowns in one line), PagedList (`total` + `onPage` when it holds only the first rows), Tabs (every panel sent; short panels only, long ones use TabLinks).
- `list-state.tsx` (client): `useListState` (search, sort, page size, page and the caller's filters in the URL), Pager (range, rows per page, pagination), `useFullRows` (a page embeds the first rows; a search, filter, sort or later page loads every row once from a `/rows/…` route handler) and RowsState (loading / retry), shared by CategoryExplorer, InvestorExplorer, PeopleExplorer and RoleTracker.
- `order.ts`: `orderRows()` and `parseSort()`, the one ordering for browser and server, and `DEAL_SORT` (PortfolioTable's keys, so a server-sorted portfolio matches the browser). `dates.ts`: `month()`, `day()` (re-exported by ui-blocks).
- `logo-image.tsx` (client): Logo's image, falling back to the monogram when the file fails to load.
- `contributors.tsx` (client): ContributorBoard (window switch, podium of three, ranked rows, empty state; scoring tooltip; `profile` links a row to /u/<handle>).
- `role-tracker.tsx` (client): RoleTracker (search + filters over paged roles; `company` adds a save toggle per row; `src` + `total` + `facets`: only the first roles are sent, the rest load on search, filter or a later page), RoleItem (one role row; `company` leads it with the company mark, `save` puts a control at its end, `closed` drops the link and reads Closed).
- `saved.tsx` (client): SaveButton (SaveToggle wired to the store in `src/saved/`). `saved-lists.tsx` (client): SavedLists (the profile's Companies · Investors · Roles, resolved by `/api/saved`: renamed slugs follow, closed roles read Closed, removed ones keep their saved name, a failed lookup reads Couldn't refresh). Both render nothing while `PROFILE_LIVE` (src/config.ts) is off.
- `tracker-table.tsx` (client): StartupTable, CategoryExplorer (category pages; `first` rows + `total` + chip `counts`, the rest from `src`) and PortfolioTable (investor and angel deals; `paged`: sorted on the server through `?sort=`, LoadMore in the footer), all with rows that open the dossier.
- `directory.tsx` (client): InvestorExplorer (`/investors`: type Segmented, "Backs" sector chips counted from rounds, picking sectors re-ranks by startups backed there) and PeopleExplorer (`/people`: most-active strip over the last 12 months of rounds, role Segmented, rows with backed-startup logos or the startup built, and latest round). Rows built by `src/data/directory.ts`; the page embeds the first 50, `/rows/investors.json` and `/rows/people.json` hold all; filters, sort, page in the URL.
- `tab-bar.tsx` (client): TabBar (phones only: the sections either side of a black search pill that focuses the page's search field; the current section is marked).
- `search.tsx` (client): SearchBox (`md` in the nav, `lg` in the hero; `primary` takes the `/` and ⌘K hotkeys; `phonePlaceholder` for narrow screens), grouped results with keyboard navigation, loading `/search-index.json` (startups, investors, categories; a route handler built from data/) on focus and `/search-people.json` only when few startups and investors match.
- `ui-page.tsx`: TopNav, SectionHead, Card, CardHead, CardBar, Well, InkPanel (+ InkCenter, coral foot of three), Banded, List, ListRow (`control`: a button at the end that the row link does not swallow), ValueCol, Pop, PageHead, Crumbs, ChipLinks (`onInk`; `strip`: one sideways line on phones, the current chip first), Facts (`long` values stack and wrap), TabLinks (Segmented of links: the tab lives in `?tab=`, only the open tab renders), LoadMore ("25 of 1,051" + Load more link; `table` for a flush table footer), ExternalLinks (`tiles`: each link's mark above its label; on phones one row that fills or scrolls), SiteShot (homepage capture from `collect:shots`; none stored renders nothing), Hero (`foot` overlaps its bottom edge), Steps.
- `connect.tsx` (client): ConnectCard (coral, setup choices as Segmented `accent`, copyable snippet), CopyCode (dark monospace well with a copy button).
- `ui-data.tsx`: Figure, Sparkline, Barcode (thin-bar histogram, black → coral), DotBurst, ArcGauge, BarChart, ShareBars, LineChart, Heatmap, Treemap, Meter.
- `ui-blocks.tsx`: CompanyCard, SectorTile, LeaderRow, DateGroup, RoundTimeline, RoundRow (a round in a list; on phones the stage joins the date line), FeedItem, Compare, CategoryCard, FundingTimeline (investors on a line past six, three on phones, fold behind "+N more"), InvestorPill, InvestorLegend, RoleTracker, ArticleList, SourceList (a title that is a bare URL reads as host and path), HeadcountView, EntityList (`limit` + `more`: first rows, then "Show all N" linking to the full list), ExperienceList, `money()`, `month()`, `day()`, `Company` / `Round` types.

## Rules

- A page ships what it shows plus small counts. A long list sends its first rows (directories, category tables, roles: the rest from `/rows/…` on demand), or pages on the server through the URL (TabLinks, LoadMore, EntityList `limit`).

- Eight or fewer choices are visible buttons (Segmented, ChipGroup), never a dropdown.
- Pills hug their content; nothing stretches a pill.
- A card earns its space: identity, state, the number that matters, the next action.
- No explainer paragraphs: labels and controls, few-word sublines at most.
- No elevated buttons. No stat-box rows by default (the ink panel's coral foot is the one sanctioned trio).
- Coral marks one thing per view: the peak, the latest, the selected.
