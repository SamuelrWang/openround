/**
 * LAYOUT MOCK ONLY (Samuel review, 2026-11-18). Hand-typed placeholder values, NOT sourced, NOT real data.
 * Fills the enriched-firm sections for one firm so the layout can be reviewed before firm enrichment runs.
 * Used only while that firm's file has none of these fields; delete this file once the pilot merges real data.
 */
import type { InvestorProfile } from "@/data/types";

type Fill = Pick<InvestorProfile, "oneLiner" | "description" | "offices" | "founded" | "aum" | "pitch" | "funds" | "programs"> & { thesis: Omit<NonNullable<InvestorProfile["thesis"]>, "categories">; team: { name: string; role: string; focus: string }[] };

const FIRM_MOCK: Record<string, Fill> = {
  "andreessen-horowitz": {
    oneLiner: "Stage-agnostic venture firm investing across software, bio, crypto and defense.",
    description: ["Multi-fund venture firm running separate funds by sector and stage, from seed to growth.", "Operates in-house teams for recruiting, go-to-market and policy for portfolio companies."],
    offices: ["San Francisco", "New York"],
    founded: "2009",
    aum: 40000,
    thesis: { stages: ["Seed", "Series A", "Series B", "Growth"], checkMin: 1, checkMax: 100, sweetSpot: "$10M – $30M Series A", leadStyle: "leads", sectors: ["ai", "infrastructure", "bio + health", "crypto", "defense", "consumer"], geography: "US first, some global" },
    pitch: { how: "Warm intro preferred; open form for speedrun", url: "https://example.com/pitch" },
    programs: [
      { name: "Speedrun", kind: "accelerator", about: "Pre-seed program for games, consumer and AI startups.", terms: "Up to $1M for equity", length: "12 weeks", cohort: "~50 companies", deadline: "Rolling", url: "https://example.com/speedrun" },
      { name: "Talent x Opportunity", kind: "fellowship", about: "Program for founders from non-traditional backgrounds.", terms: "Grant + mentorship", length: "Cohort-based", cohort: "~20 founders", deadline: "Annual", url: "https://example.com/txo" },
      { name: "Crypto Startup School", kind: "course", about: "Free course on building in crypto.", terms: "No investment", length: "Self-paced", cohort: "Open", deadline: "Anytime", url: "https://example.com/css" },
    ],
    funds: [
      { name: "AI Infrastructure Fund", vintage: "2025", size: 1700, focus: "AI" },
      { name: "Growth Fund", vintage: "2025", size: 6800, focus: "Growth" },
      { name: "American Dynamism", vintage: "2024", size: 600, focus: "Defense" },
      { name: "Bio + Health Fund", vintage: "2024", size: 500, focus: "Bio" },
    ],
    team: [
      { name: "Partner One", role: "General Partner", focus: "AI infrastructure" },
      { name: "Partner Two", role: "General Partner", focus: "Consumer, games" },
      { name: "Partner Three", role: "General Partner", focus: "Bio + health" },
      { name: "Partner Four", role: "Partner", focus: "Defense, gov tech" },
    ],
  },
};

const HUES = ["ink", "coral", "green", "sky"] as const;

export function withMock(p: InvestorProfile): { profile: InvestorProfile; mock: boolean } {
  const m = FIRM_MOCK[p.investor.slug];
  if (!m || p.oneLiner || p.description.length || p.thesis || p.programs.length) return { profile: p, mock: false };
  return {
    mock: true,
    profile: {
      ...p,
      ...m,
      hq: p.hq || "Menlo Park",
      thesis: { ...m.thesis, categories: [] },
      team: m.team.map((t, n) => ({ person: { ...p.investor, slug: `mock-${n}`, name: t.name, hue: HUES[n % 4], href: `#mock-${n}`, logo: null }, role: t.role, focus: t.focus })),
    },
  };
}
