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
