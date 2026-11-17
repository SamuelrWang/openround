/** View models the pages read. Built from the workbook by src/data/index.ts. */
import type { INVESTOR_TYPES, NEWS_TYPES, STARTUP_STAGES } from "./schema";

export type Stage = (typeof STARTUP_STAGES)[number];
export type InvestorType = (typeof INVESTOR_TYPES)[number];
export type NewsType = (typeof NEWS_TYPES)[number];
export type Confidence = "high" | "medium" | "low";

/** Logo colour slot; matches the design system's Hue. */
export type Hue = "ink" | "coral" | "black" | "sky" | "green" | "pink" | "well";

export interface Category {
  slug: string;
  name: string;
  label: string;
}

export interface Source {
  id: string;
  url: string;
  title: string;
  publisher: string;
  kind: string;
  published: string;
  retrieved: string;
}

export interface Investor {
  slug: string;
  name: string;
  type: InvestorType;
  hue: Hue;
  website: string;
}

export interface FundingRound {
  id: string;
  round: string;
  /** YYYY, YYYY-MM or YYYY-MM-DD */
  date: string;
  /** $M */
  amount: number | null;
  valuation: number | null;
  basis: "pre" | "post" | "";
  participants: { investor: Investor; lead: boolean }[];
  source: Source;
  confidence: Confidence;
}

export interface Person {
  name: string;
  role: string;
  founder: boolean;
  linkedin: string;
  x: string;
}

export interface Program {
  investor: Investor;
  batch: string;
  year: string;
}

export interface Role {
  title: string;
  team: string;
  location: string;
  remote: boolean;
  url: string;
  firstSeen: string;
}

export interface Article {
  date: string;
  headline: string;
  outlet: string;
  url: string;
  type: NewsType;
}

export interface HeadcountPoint {
  date: string;
  count: number;
  source: Source;
}

export interface Links {
  website: string;
  careers: string;
  x: string;
  linkedin: string;
  instagram: string;
  github: string;
  youtube: string;
  other: string[];
}

export interface Startup {
  slug: string;
  name: string;
  hue: Hue;
  oneLiner: string;
  description: string[];
  category: Category;
  tags: string[];
  founded: string;
  hq: string;
  stage: Stage;
  valuation: number | null;
  raised: number | null;
  links: Links;
  /** Newest first. */
  rounds: FundingRound[];
  /** Every investor across rounds, leads first. */
  investors: { investor: Investor; rounds: number; led: string[] }[];
  people: Person[];
  programs: Program[];
  /** Open roles, newest first. */
  roles: Role[];
  closedRoles: number;
  news: Article[];
  media: Article[];
  headcount: HeadcountPoint[];
  sources: Source[];
  lastVerified: string;
}

export interface SearchItem {
  type: "startup" | "category" | "investor" | "person";
  title: string;
  sub: string;
  href: string;
  /** Lower-case text matched against the query. */
  terms: string;
  hue?: Hue;
}
