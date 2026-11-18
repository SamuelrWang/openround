/**
 * Site settings. REPO_URL is the one place the GitHub repository is named; the repo does not exist yet,
 * so every "Suggest an edit" and "Report an issue" link points at this placeholder until it does.
 */
export const SITE_NAME = "Atlas";
export const REPO_URL = "https://github.com/your-org/startup-tracker";
export const REPO_BRANCH = "main";

/** GitHub's web editor for a file in the repo, which forks and opens a pull request for outside contributors. */
export const editUrl = (path: string) => `${REPO_URL}/edit/${REPO_BRANCH}/${path}`;
/** A new issue from one of the forms in .github/ISSUE_TEMPLATE, with fields prefilled. */
export const issueUrl = (template: "correction.yml" | "new-startup.yml" | "removal.yml", fields: Record<string, string> = {}) => `${REPO_URL}/issues/new?${new URLSearchParams({ template, ...fields })}`;
export const fileUrl = (path: string) => `${REPO_URL}/blob/${REPO_BRANCH}/${path}`;

/**
 * The site's public origin, the one place it is named. The domain is not chosen yet: set NEXT_PUBLIC_SITE_URL
 * on the deployment; until then links and the MCP endpoint show this placeholder.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://atlas.example").replace(/\/$/, "");
/** The read-only MCP server (src/app/api/mcp/route.ts). */
export const MCP_PATH = "/api/mcp";
export const MCP_URL = `${SITE_URL}${MCP_PATH}`;
/** Name agents see for the server in their config. */
export const MCP_NAME = SITE_NAME.toLowerCase();
