# Atlas startup tracker

An open dataset of startups (profiles, founders, funding rounds and participants, programs, open roles, news, headcount), every fact sourced, plus the site that presents it.

- **Data:** plain YAML in `data/`, validated by `npm run data:check`. CC BY 4.0.
- **Contribute:** see [CONTRIBUTING.md](CONTRIBUTING.md). Research method: [docs/RESEARCH.md](docs/RESEARCH.md).
- **Downloads:** the build writes `public/data/startups.xlsx`, `public/data/csv/*.csv` and `public/data/startups.json`; the site serves them at `/data`.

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
src/app/(site)/       /, /c/[category], /s/[startup], /investors, /investors/[investor], /people/[person], /data
```

## Commands

```bash
npm run data:check     # gate: schema, cross-references, sources
npm run dev            # regenerates exports + search index, then next dev
npm run build          # same, then next build (bad data fails the build)
npm run data:schemas   # rewrite schemas/ after changing src/data/files.ts
npm run collect:roles | collect:news | collect:formd | collect:yc | collect:logos
```

The GitHub repository URL used by "Suggest an edit" and "Report an issue" is set in `src/config.ts`.

Code: MIT. Data: CC BY 4.0. Logos in `public/logos/` (collected by `npm run collect:logos` from each company's own site) are trademarks of their owners, used only to identify them, and are not covered by either licence.
