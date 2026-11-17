/** The tracker's data shapes. Pages read these through src/data/index.ts, so a database can replace the seed later. */

export const STAGES = ["Pre-seed", "Seed", "Series A", "Series B", "Series C", "Series D+", "Public", "Acquired"] as const;
export type Stage = (typeof STAGES)[number];

/** Logo colour slot; matches the design system's Hue. */
export type Hue = "ink" | "coral" | "black" | "sky" | "green" | "pink" | "well";

export interface Category {
  slug: string;
  name: string;
  /** Few words, shown under the name. */
  label: string;
}

export interface Founder {
  name: string;
  role: string;
}

export interface Investor {
  slug: string;
  name: string;
  hue: Hue;
}

export interface FundingRound {
  stage: Stage;
  /** ISO month, e.g. "2026-10". */
  date: string;
  /** $M */
  amount: number;
  lead: Investor;
  participants: Investor[];
}

export interface Startup {
  slug: string;
  name: string;
  monogram: string;
  hue: Hue;
  oneLiner: string;
  /** Paragraphs. */
  description: string[];
  categories: Category[];
  founders: Founder[];
  stage: Stage;
  /** $M; null when undisclosed. */
  valuation: number | null;
  /** $M, all rounds. */
  raised: number;
  founded: number;
  hq: string;
  website: string;
  /** Newest first. */
  rounds: FundingRound[];
  investors: Investor[];
}
