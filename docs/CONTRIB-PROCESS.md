# Contribution issues → pull requests

Contributors never edit YAML. Every "Suggest an edit", "Suggest a startup" and "Report an issue" button opens a prefilled GitHub issue form (`.github/ISSUE_TEMPLATE/`, links built in `src/app/(site)/_edit/forms.ts`). A GitHub account is the only requirement.

The maintainer turns issues into PRs on their own machine, inside Claude Code. No GitHub Action, no API key.

## Run it
In Claude Code, in this repo:

```
/contrib --dry-run      # first: everything written to .contrib/issues/<n>/out/, nothing on GitHub
/contrib                # for real: PRs and issue comments
/contrib --issue 12     # one issue
```

`/contrib` (`.claude/commands/contrib.md`) runs:
1. `npm run contrib:process -- prepare`: open issues via `gh`, minus the handled ones (an open/merged PR "Fixes #n", or a processor comment the author hasn't answered). Removal requests are skipped: handle those by hand. Each issue gets `.contrib/issues/<n>/issue.json` and a worktree `~/.openround-contrib/issue-<n>` on branch `contrib/issue-<n>` from `origin/main`.
2. One Sonnet agent per issue (`docs/agents/contrib-verify.md`): opens every cited URL, writes only confirmed facts with sources (Rule Zero), runs `contrib:process -- check <n>`, writes `verdict.json`.
3. `npm run contrib:process -- finish`: refuses edits outside `data/{startups,investors,people}`, runs `data:check`, commits `Fixes #n` with the issue author as `Co-authored-by`, pushes, opens the PR, comments on the issue. A rejected suggestion gets a comment saying what source is missing, and the `needs-source` label.

`npm run contrib:process -- status` lists every issue's state; `-- clean <n>` drops one.

## Review
CODEOWNERS requires the maintainer's review; CI runs `data:check` on the PR. Merge it yourself.

## Credit
The PR body carries `<!-- openround-contrib issue=<n> author=<login> -->`. The leaderboard (`src/data/contributors-source.ts`) credits that login, not the maintainer who opened the PR; in git-log mode the `Contrib-Issue:` trailer and co-author line do the same. Their profile is `/u/<login>`.
