/**
 * Enums shared by the YAML schemas (files.ts), plus the relational shape of the generated exports
 * (startups.xlsx and the CSVs): one sheet per entity, related by stable ids. Relative imports only.
 */

export const STARTUP_STATUS = ["active", "acquired", "public", "shut-down"] as const;
export const CANDIDATE_DECISIONS = ["included", "rejected", "deferred"] as const;
export const STARTUP_STAGES = ["Pre-seed", "Seed", "Series A", "Series B", "Series C", "Series D+", "Public", "Acquired", "Undisclosed"] as const;
export const ROUND_TYPES = ["Pre-seed", "Seed", "Series A", "Series B", "Series C", "Series D", "Series E", "Series F", "Series G", "Series H", "Series I", "Series J", "Series K", "Growth", "IPO", "Debt", "Grant", "Other"] as const;
/** Investing organisations. Individual angels are people (data/people/), not investors. */
export const INVESTOR_TYPES = ["vc", "cvc", "accelerator", "incubator", "studio", "family-office", "angel-syndicate", "other"] as const;
export const CONFIDENCE = ["high", "medium", "low"] as const;
export const SOURCE_KINDS = ["company", "press", "registry", "database", "ats", "feed", "manual"] as const;
export const ATS_TYPES = ["greenhouse", "lever", "ashby", "workable", "rippling", "gem", "bamboohr", "breezy", "recruitee", "personio", "smartrecruiters", "freshteam", "dover", "workday", "other", "none"] as const;
export const ROLE_STATUS = ["open", "closed"] as const;
export const NEWS_TYPES = ["news", "press", "podcast", "feature", "video"] as const;
export const VALUATION_BASIS = ["post", "pre"] as const;
export const LEAD_KINDS = ["form_d", "yc", "news", "other"] as const;
export const LEAD_STATUS = ["new", "accepted", "rejected"] as const;
export const YES_NO = ["y", "n"] as const;

export type ColType = "id" | "string" | "text" | "int" | "number" | "date" | "url" | "enum" | "ref" | "list";

export interface Col {
  key: string;
  type: ColType;
  required?: boolean;
  values?: readonly string[];
  ref?: SheetName;
  width?: number;
  /** One line shown in the README sheet. */
  note?: string;
}

export interface SheetDef {
  name: SheetName;
  cols: Col[];
  /** Fact rows: carry source_id (→ Sources) and confidence. */
  sourced: boolean;
  /** Rows are their own source: url + retrieval date on the row. */
  selfSourced?: { url: string; date: string };
  about: string;
}

export type SheetName = "Categories" | "Sources" | "Startups" | "People" | "Team" | "Investors" | "Funds" | "Affiliations" | "Rounds" | "RoundParticipants" | "Programs" | "Roles" | "News" | "Headcount" | "Leads";

const SOURCE_COLS: Col[] = [
  { key: "source_id", type: "ref", ref: "Sources", required: true, width: 14, note: "Sources.id backing this row" },
  { key: "confidence", type: "enum", values: CONFIDENCE, required: true, width: 11 },
];

export const SHEETS: SheetDef[] = [
  {
    name: "Categories",
    sourced: false,
    about: "The fixed category list. One primary category per startup; narrower areas go in Startups.tags.",
    cols: [
      { key: "id", type: "id", required: true, width: 26 },
      { key: "name", type: "string", required: true, width: 28 },
      { key: "label", type: "string", required: true, width: 36 },
    ],
  },
  {
    name: "Sources",
    sourced: false,
    about: "Every document a fact came from. Fact rows point here by source_id.",
    cols: [
      { key: "id", type: "id", required: true, width: 14, note: "src-0001 style" },
      { key: "url", type: "url", required: true, width: 60 },
      { key: "title", type: "string", required: true, width: 50 },
      { key: "publisher", type: "string", width: 20 },
      { key: "kind", type: "enum", values: SOURCE_KINDS, required: true, width: 11 },
      { key: "published", type: "date", width: 12 },
      { key: "retrieved", type: "date", required: true, width: 12 },
    ],
  },
  {
    name: "Startups",
    sourced: true,
    about: "One row per startup. Social and careers columns are URLs; leave blank when unknown.",
    cols: [
      { key: "id", type: "id", required: true, width: 18, note: "URL slug, never changes" },
      { key: "tier", type: "enum", values: ["tracked", "discovered"], required: true, width: 11, note: "discovered = found and sourced, not yet enriched" },
      { key: "name", type: "string", required: true, width: 18 },
      { key: "legal_name", type: "string", width: 22, note: "As filed with regulators, e.g. Supabase, Inc. Used for Form D search" },
      { key: "one_liner", type: "string", required: true, width: 48 },
      { key: "description", type: "text", width: 70, note: "Paragraphs separated by a blank line" },
      { key: "primary_category", type: "ref", ref: "Categories", required: true, width: 22 },
      { key: "tags", type: "list", width: 30, note: "Comma separated, lower case" },
      { key: "founded", type: "int", width: 9 },
      { key: "hq", type: "string", width: 22 },
      { key: "stage", type: "enum", values: STARTUP_STAGES, width: 12 },
      { key: "status", type: "enum", values: STARTUP_STATUS, width: 11, note: "active, or how it exited" },
      { key: "exit_date", type: "date", width: 12 },
      { key: "exit_note", type: "string", width: 30, note: "e.g. Acquired by X" },
      { key: "valuation_usd_m", type: "number", width: 14, note: "Latest post-money, $M" },
      { key: "total_raised_usd_m", type: "number", width: 14, note: "$M" },
      { key: "website", type: "url", required: true, width: 26 },
      { key: "x", type: "url", width: 26 },
      { key: "linkedin", type: "url", width: 34 },
      { key: "instagram", type: "url", width: 26 },
      { key: "github", type: "url", width: 26 },
      { key: "youtube", type: "url", width: 26 },
      { key: "other_socials", type: "list", width: 30, note: "Comma separated URLs" },
      { key: "careers_url", type: "url", width: 30 },
      { key: "ats_type", type: "enum", values: ATS_TYPES, width: 11 },
      { key: "ats_board", type: "string", width: 16, note: "Board token, e.g. the 'supabase' in jobs.ashbyhq.com/supabase" },
      { key: "news_query", type: "string", width: 30, note: "News search phrase when the name alone is ambiguous" },
      { key: "last_verified", type: "date", required: true, width: 13 },
      ...SOURCE_COLS,
    ],
  },
  {
    name: "People",
    sourced: true,
    about: "Founders, executives, angels and fund partners. Public professional facts only.",
    cols: [
      { key: "id", type: "id", required: true, width: 22 },
      { key: "name", type: "string", required: true, width: 22 },
      { key: "headline", type: "string", required: true, width: 32 },
      { key: "location", type: "string", width: 18 },
      { key: "website", type: "url", width: 26 },
      { key: "x", type: "url", width: 26 },
      { key: "linkedin", type: "url", width: 34 },
      { key: "github", type: "url", width: 26 },
      ...SOURCE_COLS,
    ],
  },
  {
    name: "Team",
    sourced: true,
    about: "Who works at each startup, and who founded it.",
    cols: [
      { key: "id", type: "id", required: true, width: 32 },
      { key: "startup_id", type: "ref", ref: "Startups", required: true, width: 18 },
      { key: "person_id", type: "ref", ref: "People", required: true, width: 22 },
      { key: "role", type: "string", required: true, width: 22 },
      { key: "founder", type: "enum", values: YES_NO, required: true, width: 9 },
      ...SOURCE_COLS,
    ],
  },
  {
    name: "Investors",
    sourced: true,
    about: "Investing organisations: funds, corporates, accelerators, incubators, studios, family offices, syndicates.",
    cols: [
      { key: "id", type: "id", required: true, width: 24 },
      { key: "name", type: "string", required: true, width: 28 },
      { key: "type", type: "enum", values: INVESTOR_TYPES, required: true, width: 14 },
      { key: "hq", type: "string", width: 18 },
      { key: "founded", type: "int", width: 9 },
      { key: "aum_usd_m", type: "number", width: 12 },
      { key: "website", type: "url", width: 28 },
      { key: "x", type: "url", width: 26 },
      { key: "linkedin", type: "url", width: 34 },
      ...SOURCE_COLS,
    ],
  },
  {
    name: "Funds",
    sourced: true,
    about: "Named funds raised by investors.",
    cols: [
      { key: "id", type: "id", required: true, width: 30 },
      { key: "investor_id", type: "ref", ref: "Investors", required: true, width: 22 },
      { key: "name", type: "string", required: true, width: 26 },
      { key: "vintage", type: "int", width: 9 },
      { key: "size_usd_m", type: "number", width: 12 },
      ...SOURCE_COLS,
    ],
  },
  {
    name: "Affiliations",
    sourced: true,
    about: "People's roles at investors (partner, GP, scout).",
    cols: [
      { key: "id", type: "id", required: true, width: 32 },
      { key: "person_id", type: "ref", ref: "People", required: true, width: 22 },
      { key: "investor_id", type: "ref", ref: "Investors", required: true, width: 22 },
      { key: "role", type: "string", required: true, width: 20 },
      { key: "from", type: "date", width: 10 },
      { key: "to", type: "date", width: 10 },
      ...SOURCE_COLS,
    ],
  },
  {
    name: "Rounds",
    sourced: true,
    about: "One row per financing round. Investors go in RoundParticipants.",
    cols: [
      { key: "id", type: "id", required: true, width: 24, note: "startup-round-year, e.g. supabase-series-e-2025" },
      { key: "startup_id", type: "ref", ref: "Startups", required: true, width: 18 },
      { key: "round", type: "enum", values: ROUND_TYPES, required: true, width: 11 },
      { key: "date", type: "date", required: true, width: 12, note: "YYYY-MM-DD, YYYY-MM or YYYY" },
      { key: "amount_usd_m", type: "number", width: 12 },
      { key: "valuation_usd_m", type: "number", width: 14 },
      { key: "valuation_basis", type: "enum", values: VALUATION_BASIS, width: 10 },
      ...SOURCE_COLS,
    ],
  },
  {
    name: "RoundParticipants",
    sourced: true,
    about: "Who was in each round. lead = y for leads and co-leads.",
    cols: [
      { key: "id", type: "id", required: true, width: 40, note: "round_id:investor_id" },
      { key: "round_id", type: "ref", ref: "Rounds", required: true, width: 24 },
      { key: "investor_id", type: "string", required: true, width: 24, note: "Investors.id, or People.id for a person investing personally" },
      { key: "lead", type: "enum", values: YES_NO, required: true, width: 7 },
      ...SOURCE_COLS,
    ],
  },
  {
    name: "Programs",
    sourced: true,
    about: "Accelerator and incubator participation.",
    cols: [
      { key: "id", type: "id", required: true, width: 30 },
      { key: "startup_id", type: "ref", ref: "Startups", required: true, width: 18 },
      { key: "investor_id", type: "ref", ref: "Investors", required: true, width: 22, note: "The program's Investors row" },
      { key: "batch", type: "string", width: 14 },
      { key: "year", type: "int", width: 8 },
      ...SOURCE_COLS,
    ],
  },
  {
    name: "Roles",
    sourced: false,
    selfSourced: { url: "url", date: "last_seen" },
    about: "Open roles, written by scripts/collect/roles.ts. Roles missing from the board are marked closed, never deleted.",
    cols: [
      { key: "id", type: "id", required: true, width: 30, note: "startup:ats:board:job id" },
      { key: "startup_id", type: "ref", ref: "Startups", required: true, width: 18 },
      { key: "title", type: "string", required: true, width: 40 },
      { key: "team", type: "string", width: 22 },
      { key: "location", type: "string", width: 26 },
      { key: "remote", type: "enum", values: YES_NO, width: 8 },
      { key: "url", type: "url", required: true, width: 50 },
      { key: "first_seen", type: "date", required: true, width: 12 },
      { key: "last_seen", type: "date", required: true, width: 12 },
      { key: "status", type: "enum", values: ROLE_STATUS, required: true, width: 9 },
    ],
  },
  {
    name: "News",
    sourced: false,
    selfSourced: { url: "url", date: "retrieved" },
    about: "Coverage and media. scripts/collect/news.ts adds rows from news feeds; add podcasts and features by hand.",
    cols: [
      { key: "id", type: "id", required: true, width: 16 },
      { key: "startup_id", type: "ref", ref: "Startups", required: true, width: 18 },
      { key: "date", type: "date", required: true, width: 12 },
      { key: "headline", type: "string", required: true, width: 60 },
      { key: "outlet", type: "string", width: 20 },
      { key: "url", type: "url", required: true, width: 50 },
      { key: "type", type: "enum", values: NEWS_TYPES, required: true, width: 9 },
      { key: "retrieved", type: "date", required: true, width: 12 },
    ],
  },
  {
    name: "Headcount",
    sourced: true,
    about: "Headcount readings over time. LinkedIn figures are entered by hand, never scraped.",
    cols: [
      { key: "id", type: "id", required: true, width: 24 },
      { key: "startup_id", type: "ref", ref: "Startups", required: true, width: 18 },
      { key: "date", type: "date", required: true, width: 12 },
      { key: "count", type: "int", required: true, width: 9 },
      ...SOURCE_COLS,
    ],
  },
  {
    name: "Leads",
    sourced: false,
    selfSourced: { url: "url", date: "found" },
    about: "Unverified findings from collectors (Form D filings, YC matches). A person checks each, copies facts into the fact sheets, and sets status.",
    cols: [
      { key: "id", type: "id", required: true, width: 30 },
      { key: "startup_id", type: "ref", ref: "Startups", required: true, width: 18 },
      { key: "kind", type: "enum", values: LEAD_KINDS, required: true, width: 9 },
      { key: "title", type: "string", required: true, width: 50 },
      { key: "url", type: "url", required: true, width: 50 },
      { key: "details", type: "text", width: 50 },
      { key: "found", type: "date", required: true, width: 12 },
      { key: "status", type: "enum", values: LEAD_STATUS, required: true, width: 10 },
    ],
  },
];

export type Row = Record<string, string>;
export type Tables = Record<SheetName, Row[]>;

export function sheet(name: SheetName): SheetDef {
  const s = SHEETS.find((x) => x.name === name);
  if (!s) throw new Error(`No sheet ${name}`);
  return s;
}

export function emptyTables(): Tables {
  return Object.fromEntries(SHEETS.map((s) => [s.name, [] as Row[]])) as unknown as Tables;
}
