/** Site settings. REPO_URL is the one place the GitHub repository is named. */
import { issueMail, type IssueTemplate } from "./lib/mailto";

export const SITE_NAME = "Openround";
/**
 * Which version of the site ships (Samuel 2026-12-20). "lite": the free launch version, with no accounts, no Save
 * or saved lists, no sign-in, OAuth or billing; their pages and API routes answer 404 (src/proxy.ts). The MCP server
 * is on and free in lite (Samuel 2026-12-25): no key, no paywall whatever MCP_PAYWALL says, only the per-IP limit.
 * "full": everything, as before. One codebase: the full version's code stays and comes back by switching this.
 */
export const SITE_MODE: "lite" | "full" = "lite";
export const LITE = SITE_MODE === "lite";
/**
 * News on pages. Every item in data/news/ passed the Haiku relevance check on 2026-11-20 (scripts/news-check/);
 * the collector alone keeps every Google News hit for a name ("Proximal Ventures" on Proximal), so set this to
 * false again if unchecked items are ever merged.
 */
export const SHOW_NEWS = true;
/**
 * Whether visitors can open REPO_URL (Samuel 2026-12-25: the repo is public and open to contributions before
 * sign-in ships). While true, suggestions and corrections open GitHub issue forms and the file, history and
 * contributor-board links show. While false, nothing on the site links to the repo or calls its API: suggestions
 * and corrections are emails to CONTACT_EMAIL (issueUrl below). Removal requests are always emails, so nobody's
 * request becomes a public issue. Separate from LITE: either can change without the other.
 */
export const REPO_PUBLIC: boolean = true;
export const REPO_URL = "https://github.com/SamuelrWang/openround";
export const REPO_BRANCH = "main";

/** GitHub's web editor for a file in the repo, which forks and opens a pull request for outside contributors. */
export const editUrl = (path: string) => `${REPO_URL}/edit/${REPO_BRANCH}/${path}`;
/**
 * A new issue from one of the forms in .github/ISSUE_TEMPLATE, with fields prefilled; an email while the repo is
 * private, and always an email for removal requests (they name a person and must stay private).
 */
export const issueUrl = (template: IssueTemplate, fields: Record<string, string> = {}) =>
  REPO_PUBLIC && template !== "removal.yml" ? `${REPO_URL}/issues/new?${new URLSearchParams({ template, ...fields })}` : issueMail(CONTACT_EMAIL, SITE_URL, template, fields);
export const fileUrl = (path: string) => `${REPO_URL}/blob/${REPO_BRANCH}/${path}`;

/**
 * The site's public origin, the one place it is named. NEXT_PUBLIC_SITE_URL on the deployment overrides
 * the launch address (a custom domain later).
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://openround.samuelrwang.com").replace(/\/$/, "");
/**
 * Who runs the site, for /privacy and /terms. A line that needs one of these is left off the pages while it is
 * empty; CONTACT_EMAIL must be set (removal requests go there). LEGAL_UPDATED is the date both pages show.
 */
export const OPERATOR = "Samuel Wang";
export const CONTACT_EMAIL = "srwang@usc.edu";
export const GOVERNING_LAW = "California";
export const LEGAL_UPDATED = "2026-12-25";
/** Data and code licences, as in data/LICENSE and LICENSE. */
export const DATA_LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/";

/** The read-only MCP server (src/app/api/mcp/route.ts). */
export const MCP_PATH = "/api/mcp";
export const MCP_URL = `${SITE_URL}${MCP_PATH}`;
/** Name agents see for the server in their config. */
export const MCP_NAME = SITE_NAME.toLowerCase();

/**
 * /profile, Save buttons and the Profile nav link: live in the full site (Samuel 2026-12-01, shipped with accounts
 * and MCP access), off in lite. Saved items live in the browser (src/saved/).
 */
export const PROFILE_LIVE = !LITE;
/**
 * The made-up sample people (the mock head on /profile, demo /u/* pages): dev only, never in production, until
 * real public profiles exist.
 */
export const SAMPLE_PROFILES = process.env.NODE_ENV !== "production";

/**
 * Contributor preview (Samuel 2026-11-28, to see the flow on the live site before anyone has contributed): while
 * true and the real board is empty, production shows the fictional sample contributors (src/data/contributors-demo.ts)
 * on /contribute, their /u/<login> pages, and one credited History row on the Replit page, all labelled as
 * samples. Dev only now (pre-launch review, 2026-12-03): production never shows fictional contributors.
 */
export const CONTRIB_PREVIEW = process.env.NODE_ENV !== "production";
