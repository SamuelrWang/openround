/** View models the pages read. Built from the workbook by src/data/index.ts. */
import type { INVESTOR_TYPES, NEWS_TYPES, STARTUP_STAGES } from "./schema";
import type { RoleCategory } from "./role-category";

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

/** Anything that can sit in a round: an investing organisation or a person investing personally. */
export interface Investor {
  slug: string;
  name: string;
  type: InvestorType | "person";
  hue: Hue;
  href: string;
  logo: string | null;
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
  slug: string;
  name: string;
  role: string;
  founder: boolean;
  hue: Hue;
  x: string;
  linkedin: string;
}

export interface MediaItem {
  date: string;
  title: string;
  outlet: string;
  url: string;
  type: string;
}

/** One deal an investor (org or person) took part in. */
export interface Deal {
  startup: Startup;
  round: FundingRound;
  lead: boolean;
}

export interface PersonProfile {
  slug: string;
  name: string;
  hue: Hue;
  headline: string;
  location: string;
  links: { website: string; x: string; linkedin: string; github: string; youtube: string };
  /** Tracked startups this person founded or works at. */
  companies: { startup: Startup; role: string; founder: boolean; from: string; to: string }[];
  experience: { org: string; role: string; from: string; to: string; outcome: string; source: Source }[];
  education: { school: string; degree: string; year: string; source: Source }[];
  affiliations: { investor: Investor; role: string; from: string; to: string; source: Source }[];
  deals: Deal[];
  cofounders: { person: Investor; startup: Startup }[];
  coinvestors: { investor: Investor; count: number }[];
  media: MediaItem[];
  sources: Source[];
}

export interface InvestorProfile {
  investor: Investor;
  type: InvestorType;
  hq: string;
  founded: string;
  aum: number | null;
  /** Reputation tier (data:firm-tiers); null until tiered. */
  tier: 1 | 2 | 3 | null;
  links: { website: string; x: string; linkedin: string; github: string; youtube: string };
  oneLiner: string;
  /** Paragraphs. */
  description: string[];
  offices: string[];
  thesis: { stages: string[]; checkMin: number | null; checkMax: number | null; sweetSpot: string; leadStyle: string; sectors: string[]; geography: string; categories: Category[] } | null;
  pitch: { how: string; url: string } | null;
  funds: { name: string; vintage: string; size: number | null; focus: string }[];
  program: { terms: string; applicationUrl: string; nextDeadline: string } | null;
  programs: { name: string; kind: string; about: string; terms: string; length: string; cohort: string; deadline: string; url: string }[];
  batches: { name: string; start: string; end: string; size: number | null }[];
  team: { person: Investor; role: string; focus: string }[];
  deals: Deal[];
  alumni: { startup: Startup; batch: string; year: string }[];
  coinvestors: { investor: Investor; count: number }[];
  categoryMix: { category: Category; count: number }[];
  exits: Startup[];
  media: MediaItem[];
  sources: Source[];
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
  /** Job function from the role index. */
  category: RoleCategory;
  /** Normalized places: "Remote", cities, or a country. */
  locations: string[];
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
  status: "active" | "acquired" | "public" | "shut-down";
  /** tracked: full sourced profile · discovered: found and sourced (website, one-liner), not yet enriched. */
  tier: "tracked" | "discovered";
  foundVia: { label: string; url: string; retrieved: string }[];
  review: string[];
  /** Public path of the stored logo, e.g. /logos/startups/modal.svg */
  logo: string | null;
  exit: { date: string; note: string; source: Source } | null;
  valuation: number | null;
  /** Stated total, else the sum of known round amounts (raisedSummed). Null when neither exists. */
  raised: number | null;
  raisedSummed: boolean;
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
  /** Core facts and links the page still lacks (src/data/index.ts missingOf), for the Needs info badge. */
  missing: string[];
}

export interface SearchItem {
  type: "startup" | "category" | "investor" | "person";
  title: string;
  sub: string;
  href: string;
  /** Lower-case text matched against the query; when absent the search box uses title + sub. */
  terms?: string;
  hue?: Hue;
  logo?: string;
}
