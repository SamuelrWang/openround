/**
 * MOCK DATA for the Profile design preview. Invented people, no auth, no backend.
 * Nothing here comes from data/ and nothing here may ever be written to data/.
 *
 * Handles match the dev leaderboard's demo contributors (src/data/contributors-demo.ts), so a row on
 * /contribute opens the matching /u/<handle>, and score, PR count, startups added and rank are read from
 * that same demo board: the profile and the board can't disagree. "Facts sourced" is not scored yet,
 * so it is typed here.
 *
 * Startups and roles shown on a profile are real entries picked from the data layer at render time.
 */
import { byRank, getStartups, type Startup } from "@/data";
import { boards } from "@/data/contributors";
import { demoContributions } from "@/data/contributors-demo";
import type { Hue } from "@/design/ui";

export interface MockProfile {
  handle: string;
  name: string;
  hue: Hue;
  /** Role line: what they do. */
  role: string;
  location: string;
  bio: string;
  /** ISO date joined. */
  joined: string;
  /** Every link is a placeholder: invented handles or the reserved .example domain. */
  links: { linkedin?: string; x?: string; github?: string; website?: string; other?: { label: string; href: string }[] };
  factsSourced: number;
  /** Categories they mostly work on (category slugs). */
  focus: string[];
}

/** The signed-in viewer on /profile. */
export const ME = "ana-ruiz";

export const PROFILES: MockProfile[] = [
  {
    handle: "mira-k",
    name: "Mira Kalnins",
    hue: "coral",
    role: "Climate tech analyst",
    location: "Riga",
    bio: "Tracks grid-scale storage and geothermal. Mostly fixing funding rounds from filings.",
    joined: "2026-06-02",
    links: { linkedin: "https://www.linkedin.com/in/demo-mira-kalnins", x: "https://x.com/demo_mirak", github: "https://github.com/demo-mira-k", website: "https://mira.example" },
    factsSourced: 214,
    focus: ["energy-climate", "ai-infrastructure"],
  },
  {
    handle: "devon-lee",
    name: "Devon Lee-Archer",
    hue: "sky",
    role: "Seed investor",
    location: "Austin",
    bio: "Early-stage generalist. Adds startups from demo days the week they present.",
    joined: "2026-07-14",
    links: { linkedin: "https://www.linkedin.com/in/demo-devon-lee-archer", x: "https://x.com/demo_devonla", website: "https://devon.example" },
    factsSourced: 133,
    focus: ["fintech", "developer-tools"],
  },
  {
    handle: "tomasz-w",
    name: "Tomasz Wierzbicki",
    hue: "ink",
    role: "Defense engineer",
    location: "Kraków",
    bio: "Hardware and defense. Checks founding years and HQs against registry filings.",
    joined: "2026-05-20",
    links: { github: "https://github.com/demo-tomasz-w", website: "https://tomasz.example", other: [{ label: "Newsletter", href: "https://letters.example/tomasz" }] },
    factsSourced: 98,
    focus: ["defense", "space"],
  },
  {
    handle: "ana-ruiz",
    name: "Ana Ruiz Okafor",
    hue: "green",
    role: "Bio founder in residence",
    location: "Lisbon",
    bio: "Biotech and neurotech. I source founders and rounds from press and SEC Form D.",
    joined: "2026-08-09",
    links: {
      linkedin: "https://www.linkedin.com/in/demo-ana-ruiz-okafor",
      x: "https://x.com/demo_anaruiz",
      github: "https://github.com/demo-ana-ruiz",
      website: "https://anaruiz.example",
      other: [{ label: "Substack", href: "https://anaruiz-notes.example" }],
    },
    factsSourced: 61,
    focus: ["biotech", "neurotech"],
  },
  {
    handle: "jules-b",
    name: "Jules Brannigan",
    hue: "pink",
    role: "Student, economics",
    location: "Dublin",
    bio: "Learning the startup map by fixing it.",
    joined: "2026-09-30",
    links: { linkedin: "https://www.linkedin.com/in/demo-jules-brannigan" },
    factsSourced: 22,
    focus: ["social-platforms"],
  },
  {
    handle: "priya-s",
    name: "Priya Sundaresh",
    hue: "black",
    role: "Product manager",
    location: "Bengaluru",
    bio: "Developer tools and AI infra.",
    joined: "2026-10-11",
    links: { x: "https://x.com/demo_priyasun", website: "https://priya.example" },
    factsSourced: 17,
    focus: ["developer-tools"],
  },
  {
    handle: "kofi-a",
    name: "Kofi Asante-Bell",
    hue: "sky",
    role: "Operator",
    location: "Accra",
    bio: "Fintech in West Africa and the US.",
    joined: "2026-10-20",
    links: { linkedin: "https://www.linkedin.com/in/demo-kofi-asante-bell" },
    factsSourced: 12,
    focus: ["fintech"],
  },
  {
    handle: "noor-h",
    name: "Noor Haddadin",
    hue: "coral",
    role: "Researcher",
    location: "Amman",
    bio: "Robotics and autonomy.",
    joined: "2026-08-01",
    links: { github: "https://github.com/demo-noor-h" },
    factsSourced: 9,
    focus: ["robotics"],
  },
];

export const getMockProfile = (handle: string) => PROFILES.find((p) => p.handle === handle) ?? null;

/** Profile link for a leaderboard login, only when a mock profile exists for it. */
export const profileHref = (login?: string) => (login && getMockProfile(login) ? `/u/${login}` : undefined);

/** Fixed clock: the demo board is relative to "now", and a fixed date keeps the page static. */
const NOW = new Date("2026-11-18T12:00:00Z");
const BOARD = boards(demoContributions(NOW), NOW).all;

export interface MockStats {
  rank: number | null;
  of: number;
  score: number;
  /** Merged PRs. */
  edits: number;
  startupsAdded: number;
  factsSourced: number;
}

export function mockStats(p: MockProfile): MockStats {
  const i = BOARD.findIndex((r) => r.login === p.handle);
  const row = BOARD[i];
  return { rank: i < 0 ? null : i + 1, of: BOARD.length, score: row?.score ?? 0, edits: row?.contributions ?? 0, startupsAdded: row?.startupsAdded ?? 0, factsSourced: p.factsSourced };
}

/** Recent contributions: verb + what, against real startups picked from the data layer. */
const KINDS = [
  { kind: "Added", what: "New startup" },
  { kind: "Fixed", what: "Funding round" },
  { kind: "Sourced", what: "Founders" },
  { kind: "Fixed", what: "Website and HQ" },
  { kind: "Sourced", what: "Founded year" },
  { kind: "Added", what: "Investor" },
] as const;

export interface MockContribution {
  startup: Startup;
  kind: (typeof KINDS)[number]["kind"];
  what: string;
  date: string;
}

async function tracked() {
  return (await getStartups()).filter((s) => s.tier === "tracked" && s.status === "active").sort(byRank);
}

export async function mockContributions(p: MockProfile, n = 6): Promise<MockContribution[]> {
  const pool = await tracked();
  const seed = PROFILES.indexOf(p) * 7 + 3;
  return Array.from({ length: Math.min(n, pool.length) }, (_, i) => {
    const k = KINDS[(i + seed) % KINDS.length];
    const d = new Date(NOW.getTime() - (i * 4 + (seed % 3) + 1) * 86_400_000);
    return { startup: pool[(seed + i * 5) % pool.length], kind: k.kind, what: k.what, date: d.toISOString().slice(0, 10) };
  });
}

/** The viewer's saved companies and roles (private). */
export async function mockSaved() {
  const pool = await tracked();
  const companies = pool.slice(0, 6).map((s, i) => ({ startup: s, saved: new Date(NOW.getTime() - (i * 3 + 1) * 86_400_000).toISOString().slice(0, 10) }));
  const roles = pool
    .filter((s) => s.roles.length > 0)
    .slice(0, 5)
    .map((s) => ({ startup: s, role: s.roles[0] }));
  return { companies, roles };
}
