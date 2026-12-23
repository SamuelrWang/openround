/**
 * Contributions by email, for while the GitHub repo is private (REPO_PUBLIC in src/config.ts): the same requests
 * as the issue forms in .github/ISSUE_TEMPLATE, as a mailto: link with a subject and a short body to fill in.
 */
export type IssueTemplate = "correction.yml" | "new-startup.yml" | "removal.yml" | "edit-startup.yml" | "edit-investor.yml" | "edit-person.yml";

/** encodeURIComponent writes spaces as %20; URLSearchParams would write "+", which mail apps show as a plus. */
export function mailto(to: string, subject: string, body: string[]) {
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.join("\n"))}`;
}

const NEW_STARTUP = (category: string) => ["Startup:", "Website:", `Category: ${category}`, "Source link:"];
const REMOVAL = (page: string) => [`Page: ${page}`, "What to remove:", "How we can confirm it's you:"];
const EDIT = (page: string) => [`Page: ${page}`, "What's wrong or missing:", "Source link:"];

/**
 * The email for one of the issue forms. Of the form's fields it uses `title`, `page` (a path on the site) and
 * `category`; the rest prefill the form only, and would make the email long.
 */
export function issueMail(to: string, siteUrl: string, template: IssueTemplate, { title, page, category = "" }: Record<string, string>) {
  const url = page ? `${siteUrl}${page}` : "";
  if (template === "new-startup.yml") return mailto(to, title ?? "Suggest a startup", NEW_STARTUP(category));
  if (template === "removal.yml") return mailto(to, title ?? "Removal request", REMOVAL(url));
  return mailto(to, title ?? "Correction", EDIT(url));
}
