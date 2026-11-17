/**
 * Schemas for the YAML files in data/. These are the source of truth's contract: `npm run data:check`
 * parses every file with them, and scripts/export-schemas.ts writes them out as JSON Schema for editors.
 * Relative imports only, so scripts can run this through tsx.
 */
import { z } from "zod";
import { CONFIDENCE, INVESTOR_TYPES, NEWS_TYPES, ROUND_TYPES, SOURCE_KINDS, STARTUP_STAGES, VALUATION_BASIS, ATS_TYPES, LEAD_KINDS, LEAD_STATUS } from "./schema";

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "lower-case words joined by hyphens");
const date = z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, "YYYY-MM-DD, YYYY-MM or YYYY");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const url = z.url({ protocol: /^https?$/ });
const money = z.number().nonnegative().describe("US$ millions");
const sourceKey = z.string().regex(/^[a-z0-9-]+$/).describe("Key into this file's sources");
const cited = { source: sourceKey, confidence: z.enum(CONFIDENCE) };

export const SourceDef = z.strictObject({
  url,
  title: z.string().min(1),
  publisher: z.string().optional(),
  kind: z.enum(SOURCE_KINDS),
  published: date.optional(),
  retrieved: day,
});

export const CategoriesFile = z.array(z.strictObject({ id: slug, name: z.string().min(1), label: z.string().min(1) }));

export const InvestorFile = z.strictObject({
  id: slug,
  name: z.string().min(1),
  type: z.enum(INVESTOR_TYPES).describe("vc fund · angel (person or personal vehicle) · accelerator · incubator · corporate · other"),
  website: url.optional(),
  x: url.optional(),
  linkedin: url.optional(),
  sources: z.record(sourceKey, SourceDef),
  ...cited,
});

export const StartupFile = z.strictObject({
  id: slug.describe("URL slug; must match the file name; never changes"),
  name: z.string().min(1),
  legal_name: z.string().optional().describe("As filed with regulators; used for Form D search"),
  one_liner: z.string().min(1).max(90),
  description: z.string().min(1).describe("Paragraphs separated by a blank line"),
  category: slug.describe("Primary category id from data/categories.yaml"),
  tags: z.array(z.string().regex(/^[a-z0-9 &+.-]+$/)).default([]),
  founded: z.number().int().min(1900).max(2100).optional(),
  hq: z.string().optional(),
  stage: z.enum(STARTUP_STAGES),
  valuation_usd_m: money.optional().describe("Latest post-money, US$ millions"),
  total_raised_usd_m: money.optional(),
  links: z.strictObject({
    website: url,
    careers: url.optional(),
    x: url.optional(),
    linkedin: url.optional(),
    instagram: url.optional(),
    github: url.optional(),
    youtube: url.optional(),
    other: z.array(url).optional(),
  }),
  ats: z.strictObject({ type: z.enum(ATS_TYPES), board: z.string().min(1) }).optional().describe("Public job board read by collect:roles"),
  news_query: z.string().optional().describe("News search phrase when the name alone is ambiguous"),
  last_verified: day,
  ...cited,
  people: z.array(z.strictObject({ name: z.string().min(1), role: z.string().min(1), founder: z.boolean(), linkedin: url.optional(), x: url.optional(), ...cited })).default([]),
  rounds: z
    .array(
      z.strictObject({
        round: z.enum(ROUND_TYPES),
        date,
        amount_usd_m: money.optional(),
        valuation_usd_m: money.optional(),
        valuation_basis: z.enum(VALUATION_BASIS).optional(),
        leads: z.array(slug).default([]).describe("Investor ids that led or co-led"),
        investors: z.array(slug).default([]).describe("Other participating investor ids"),
        ...cited,
      }),
    )
    .default([]),
  programs: z.array(z.strictObject({ program: slug.describe("Investor id of an accelerator or incubator"), batch: z.string().optional(), year: z.number().int().optional(), ...cited })).default([]),
  headcount: z.array(z.strictObject({ date, count: z.number().int().positive(), ...cited })).default([]),
  press: z.array(z.strictObject({ date, headline: z.string().min(1), outlet: z.string().optional(), url, type: z.enum(NEWS_TYPES), retrieved: day })).default([]).describe("Company announcements, features, podcasts, videos"),
  sources: z.record(sourceKey, SourceDef),
});

export const RolesFile = z.strictObject({
  startup: slug,
  board: z.string(),
  checked: day,
  roles: z.array(
    z.strictObject({
      id: z.string(),
      title: z.string(),
      team: z.string().optional(),
      location: z.string().optional(),
      remote: z.boolean(),
      url,
      first_seen: day,
      last_seen: day,
      status: z.enum(["open", "closed"]),
    }),
  ),
});

export const NewsFile = z.strictObject({
  startup: slug,
  checked: day,
  items: z.array(z.strictObject({ id: z.string(), date, headline: z.string(), outlet: z.string().optional(), url, retrieved: day })),
});

export const LeadsFile = z.strictObject({
  startup: slug,
  items: z.array(z.strictObject({ id: z.string(), kind: z.enum(LEAD_KINDS), title: z.string(), url, details: z.string().optional(), found: day, status: z.enum(LEAD_STATUS) })),
});

export type StartupDoc = z.infer<typeof StartupFile>;
export type InvestorDoc = z.infer<typeof InvestorFile>;
export type CategoryDoc = z.infer<typeof CategoriesFile>[number];
export type RolesDoc = z.infer<typeof RolesFile>;
export type NewsDoc = z.infer<typeof NewsFile>;
export type LeadsDoc = z.infer<typeof LeadsFile>;
export type SourceDoc = z.infer<typeof SourceDef>;

/** Key order for writing files, so diffs stay small and stable. */
export const STARTUP_KEY_ORDER = ["id", "name", "legal_name", "one_liner", "description", "category", "tags", "founded", "hq", "stage", "valuation_usd_m", "total_raised_usd_m", "links", "ats", "news_query", "last_verified", "source", "confidence", "people", "rounds", "programs", "headcount", "press", "sources"];
