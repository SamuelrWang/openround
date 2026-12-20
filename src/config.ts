/**
 * Site settings. REPO_URL is the one place the GitHub repository is named; the repo is private until launch,
 * so "Suggest an edit" and "Report an issue" links work for collaborators only until it is public.
 */
export const SITE_NAME = "Openround";
/**
 * Which version of the site ships (Samuel 2026-12-20). "lite": the free launch version, with no accounts, no Save
 * or saved lists, no MCP server, sign-in, OAuth or billing; their pages and API routes answer 404 (src/proxy.ts).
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
export const REPO_URL = "https://github.com/SamuelrWang/openround";
export const REPO_BRANCH = "main";

/** GitHub's web editor for a file in the repo, which forks and opens a pull request for outside contributors. */
export const editUrl = (path: string) => `${REPO_URL}/edit/${REPO_BRANCH}/${path}`;
/** A new issue from one of the forms in .github/ISSUE_TEMPLATE, with fields prefilled. */
export const issueUrl = (template: "correction.yml" | "new-startup.yml" | "removal.yml" | "edit-startup.yml" | "edit-investor.yml" | "edit-person.yml", fields: Record<string, string> = {}) => `${REPO_URL}/issues/new?${new URLSearchParams({ template, ...fields })}`;
export const fileUrl = (path: string) => `${REPO_URL}/blob/${REPO_BRANCH}/${path}`;

/**
 * The site's public origin, the one place it is named. The domain is not chosen yet: set NEXT_PUBLIC_SITE_URL
 * on the deployment; until then links and the MCP endpoint show this placeholder.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://openround.example").replace(/\/$/, "");
/**
 * Who runs the site, for /privacy and /terms. Not decided yet (open in docs/LAUNCH-PLAN.md): each line that needs
 * one of these is left off the pages while it is empty. LEGAL_UPDATED is the date both pages show.
 */
export const OPERATOR = "";
export const CONTACT_EMAIL = "";
export const GOVERNING_LAW = "";
export const LEGAL_UPDATED = "2026-12-05";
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
