/**
 * Fictional contributors so the board can be seen in `next dev` before anyone has contributed.
 * Used only when NODE_ENV is development AND the real board is empty; a build never shows these.
 * They go through the real scoring, so the preview matches what real PRs would produce.
 */
import type { Contribution, FileChange } from "./contributors";

const files = (added: number, edited: number, people = 0): FileChange[] => [
  ...Array.from({ length: added }, (_, i) => ({ path: `data/startups/demo-${i}.yaml`, status: "added" as const })),
  ...Array.from({ length: edited }, (_, i) => ({ path: `data/startups/demo-edit-${i}.yaml`, status: "modified" as const })),
  ...Array.from({ length: people }, (_, i) => ({ path: `data/people/demo-${i}.yaml`, status: "added" as const })),
];

// handle, then PRs as [days ago, startups added, files edited, people added]
const PEOPLE: [string, [number, number, number, number?][]][] = [
  ["mira-k", [[1, 3, 2, 2], [4, 2, 0, 1], [12, 0, 9], [40, 4, 1, 3]]],
  ["devon-lee", [[2, 1, 4], [6, 2, 1, 2], [25, 0, 12]]],
  ["tomasz-w", [[3, 0, 6], [9, 1, 2], [33, 2, 0, 1], [70, 0, 15]]],
  ["ana-ruiz", [[5, 1, 1], [18, 0, 5]]],
  ["jules-b", [[8, 0, 3], [21, 1, 0]]],
  ["priya-s", [[15, 0, 4]]],
  ["kofi-a", [[27, 1, 0]]],
  ["noor-h", [[52, 0, 2], [90, 0, 3]]],
];

/** The preview's sample History row on a real page (CONTRIB_PREVIEW): how a credited contribution reads there. */
export const DEMO_HISTORY = { file: "data/startups/replit.yaml", login: "mira-k", date: "2026-11-27", subject: "Sample contribution: Series D round sourced" };

/** The fictional logins, so production can refuse their /u pages (src/proxy.ts). */
export const DEMO_LOGINS = new Set(PEOPLE.map(([login]) => login));

export function demoContributions(now: Date): Contribution[] {
  return PEOPLE.flatMap(([login, prs]) =>
    prs.map(([ago, added, edited, people = 0]) => ({
      author: { key: `demo-${login}`, name: login, login },
      date: new Date(now.getTime() - ago * 86_400_000).toISOString(),
      kind: "pr" as const,
      files: files(added, edited, people),
    })),
  );
}
