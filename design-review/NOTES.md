# /people redesign options (2026-12-25)

Switch with `?view=` on /people (default, no param = current page unchanged). Every value comes from data/ via `personRows()` in `src/data/directory.ts`: rounds (portfolio, latest round, led count, sectors, last-12-month activity), people's company links (built startup + its category, stage, raised) and firm affiliations. Nothing typed or invented.

- **A. Rich rows** `?view=rich`: Person · Backs or built (4 logos of best-funded startups backed + "Scale AI, Saronic Technologies +56" + top two sectors; founders/operators view: the startup they built with category · stage · raised) · Latest round (startup, round, month) · Investments · Led. Phones: logos line under the name, counts below. Screens: a-rich-*.png, a-rich-founders-*.png.
- **B. Card grid** `?view=cards`: tiles in the card, 4 per row at 1440, 1 per row on phones: identity, 4 portfolio logos with names (or built company facts, or firm), latest round, counts. No column sort (rank order + role filter + search + pager). Screens: b-cards-*.png, b-cards-founders-*.png.
- **C. Most active + rich rows** `?view=active`: strip of top 6 by rounds joined in the 12 months before the newest tracked round (anchored on data, not the clock), each with logos of those startups; sideways scroll on phones; hidden while searching or filtering. Then table A. Screens: c-active-*.png.

Components: `PersonCompanies`, `PersonLatest`, `PersonTile`, `ActiveStrip`, `PeopleExplorer` (`active` prop, `?view=`) in `src/design/directory.tsx`; CSS in `src/design/surfaces.module.css`; playground specimen "People variants" in `src/app/playground/g-tracker.tsx`.

Finish-up notes once one is picked:
- `/rows/people.json` grew from ~3.9 MB to ~9.6 MB with the new fields; trim to what the picked view needs (e.g. drop recentMarks unless C, 4 portfolio marks not 5, omit empty fields).
- Delete the unused views and the `view` URL param.
- Data quirk seen: two startups named "Emerald AI" (different slugs); portfolio marks are deduped by name.
