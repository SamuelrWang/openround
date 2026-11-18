/**
 * Schemas for the YAML files in data/. These are the source of truth's contract: `npm run data:check`
 * parses every file with them, and scripts/export-schemas.ts writes them out as JSON Schema for editors.
 * Relative imports only, so scripts can run this through tsx.
 */
import { z } from "zod";
import { ROLE_CATEGORIES } from "./role-category";
import { CANDIDATE_DECISIONS, STARTUP_STATUS, CONFIDENCE, INVESTOR_TYPES, NEWS_TYPES, ROUND_TYPES, SOURCE_KINDS, STARTUP_STAGES, VALUATION_BASIS, ATS_TYPES, LEAD_KINDS, LEAD_STATUS } from "./schema";

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "lower-case words joined by hyphens");
const date = z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, "YYYY-MM-DD, YYYY-MM or YYYY");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const url = z.url({ protocol: /^https?$/ });
const money = z.number().nonnegative().describe("US$ millions");
const sourceKey = z.string().regex(/^[a-z0-9-]+$/).describe("Key into this file's sources");
const cited = { source: sourceKey, confidence: z.enum(CONFIDENCE) };
/** Written by collect:logos. The image is the owner's trademark, stored in public/logos/ (not CC BY). */
const logo = z.strictObject({ file: z.string().regex(/^logos\/(startups|investors|archive)\/[a-z0-9-]+\.(svg|png)$/), source_url: url, retrieved: day }).optional();

export const SourceDef = z.strictObject({
  url,
  title: z.string().min(1),
  publisher: z.string().optional(),
  kind: z.enum(SOURCE_KINDS),
  published: date.optional(),
  retrieved: day,
});

export const CategoriesFile = z.array(z.strictObject({ id: slug, name: z.string().min(1), label: z.string().min(1) }));

const socials = z.strictObject({ website: url.optional(), x: url.optional(), linkedin: url.optional(), github: url.optional(), youtube: url.optional() });
const media = z.array(z.strictObject({ date, title: z.string().min(1), outlet: z.string().optional(), url, type: z.enum(["press", "feature", "podcast", "video", "talk", "news"]), retrieved: day })).default([]);

export const InvestorFile = z.strictObject({
  id: slug,
  name: z.string().min(1),
  type: z.enum(INVESTOR_TYPES).describe("vc · cvc (corporate or corporate venture arm) · accelerator · incubator · studio · family-office · angel-syndicate · other (asset manager, sovereign fund, bank)"),
  hq: z.string().optional(),
  founded: z.number().int().optional(),
  aum_usd_m: z.number().nonnegative().optional().describe("Assets under management, US$ millions"),
  logo,
  links: socials.default({}),
  ...cited,
  thesis: z.strictObject({ stages: z.array(z.enum(ROUND_TYPES)).default([]), check_min_usd_m: z.number().optional(), check_max_usd_m: z.number().optional(), categories: z.array(slug).default([]), ...cited }).optional().describe("Stated focus; the site also computes the actual mix from rounds"),
  funds: z.array(z.strictObject({ name: z.string().min(1), vintage: z.number().int().optional(), size_usd_m: z.number().optional(), ...cited })).default([]),
  program: z.strictObject({ terms: z.string().min(1), application_url: url.optional(), next_deadline: day.optional(), ...cited }).optional().describe("Accelerators and incubators: the standard deal"),
  batches: z.array(z.strictObject({ name: z.string().min(1), start: date.optional(), end: date.optional(), size: z.number().int().optional(), ...cited })).default([]),
  portfolio_url: url.optional().describe("The firm's own portfolio page"),
  reputation_tier: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional().describe("npm run data:firm-tiers. 1 = on a curated ranking (data/firm-rankings.yaml); 2 = led ≥3 or in ≥8 tracked rounds, or a sourced fund/AUM ≥ $100M; 3 = the rest"),
  tier_reason: z.string().optional().describe("Why this tier: the ranking, or the computed counts"),
  tier_source: sourceKey.optional().describe("Tier 1: the ranking page in sources"),
  press: media,
  sources: z.record(sourceKey, SourceDef),
});

export const PersonFile = z.strictObject({
  id: slug,
  name: z.string().min(1),
  headline: z.string().min(1).describe("Current role in a few words"),
  location: z.string().optional().describe("City or region only; never a home address"),
  links: socials.default({}),
  ...cited,
  field_sources: z.record(z.string(), sourceKey).optional().describe("Per-field sources written by data:merge"),
  /** Untracked companies only; roles at tracked startups come from each startup's people list. */
  experience: z.array(z.strictObject({ org: z.string().min(1), role: z.string().min(1), from: date.optional(), to: date.optional(), outcome: z.string().optional().describe("e.g. Acquired by X, 2018"), ...cited })).default([]),
  education: z.array(z.strictObject({ school: z.string().min(1), degree: z.string().optional(), year: z.number().int().optional(), ...cited })).default([]),
  affiliations: z.array(z.strictObject({ investor: slug, role: z.string().min(1), from: date.optional(), to: date.optional(), ...cited })).default([]).describe("Partner, GP or scout roles at investors in data/investors/"),
  media: media.describe("Talks, podcasts, interviews, press"),
  sources: z.record(sourceKey, SourceDef),
});

export const StartupFile = z.strictObject({
  tier: z.enum(["tracked", "discovered"]).default("tracked").describe("tracked: full, sourced profile that meets the inclusion rules · discovered: found and sourced (name, website, one-liner) but not yet enriched"),
  id: slug.describe("URL slug; must match the file name; never changes"),
  name: z.string().min(1),
  legal_name: z.string().optional().describe("As filed with regulators; used for Form D search"),
  one_liner: z.string().min(1).max(90),
  description: z.string().min(1).optional().describe("Two short paragraphs separated by a blank line, sourced; flagged \"needs description\" in review when missing"),
  category: slug.describe("Primary category id from data/categories.yaml"),
  tags: z.array(z.string().regex(/^[a-z0-9 &+.-]+$/)).default([]),
  founded: z.number().int().min(1900).max(2100).optional(),
  founded_basis: z.enum(["accelerator_batch"]).optional().describe("Set when founded is the top-accelerator batch year (Samuel ruling 2026-11-18); its source is the program page in field_sources.founded"),
  hq: z.string().optional(),
  stage: z.enum(STARTUP_STAGES).optional().describe("Required for tracked"),
  logo,
  status: z.enum(STARTUP_STATUS).default("active").describe("Exited companies stay in the data and leave the active tables"),
  exit: z.strictObject({ date, note: z.string().min(1).describe("e.g. Acquired by X; Listed on NYSE"), source: sourceKey, confidence: z.enum(CONFIDENCE) }).optional(),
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
  found_via: z.array(z.strictObject({ label: z.string().min(1), url, retrieved: day })).optional().describe("Directories, lists or news where the startup was found"),
  review: z.array(z.string()).optional().describe("Open questions for a reviewer, e.g. category_unsure, has_parent, conflict"),
  field_sources: z.record(z.string(), sourceKey).optional().describe("Per-field sources written by data:merge, e.g. founded: crunchbase-2026-01; overrides `source` for that field"),
  people: z.array(z.strictObject({ person: slug.describe("Person id from data/people/"), role: z.string().min(1), founder: z.boolean(), from: date.optional(), to: date.optional(), ...cited })).default([]),
  rounds: z
    .array(
      z.strictObject({
        round: z.enum(ROUND_TYPES),
        date,
        amount_usd_m: money.optional(),
        valuation_usd_m: money.optional(),
        valuation_basis: z.enum(VALUATION_BASIS).optional(),
        leads: z.array(slug).default([]).describe("Ids that led or co-led: investors (data/investors/) or people investing personally (data/people/)"),
        investors: z.array(slug).default([]).describe("Other participants: investor or person ids"),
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
      category: z.enum(ROLE_CATEGORIES).optional().describe("Job function from the role index (src/data/role-category.ts)"),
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

export const CandidatesFile = z.strictObject({
  category: slug,
  updated: day,
  items: z.array(
    z.strictObject({
      name: z.string().min(1),
      website: url.optional(),
      decision: z.enum(CANDIDATE_DECISIONS),
      reason: z.string().min(1).describe("Why included, rejected or deferred, e.g. founded 2014; acquired by X 2025; below top 30"),
      startup: slug.optional().describe("Startup id when included"),
      source_url: url.optional().describe("Rule Zero: the page that shows the reason (required for rejected and deferred in --strict)"),
      retrieved: day.optional(),
    }),
  ),
});

/** data/archive/: startups cut from the site (Samuel ruling 2026-11-18: unknown YC-only companies) and people
 *  whose only startup was cut. Same file plus why and when; never loaded by the site. */
const archived = { archived_reason: z.string().min(1), archived_on: day };
export const ArchivedStartupFile = StartupFile.extend(archived);
export const ArchivedPersonFile = PersonFile.extend(archived);

export type StartupDoc = z.infer<typeof StartupFile>;
export type CandidatesDoc = z.infer<typeof CandidatesFile>;
export type InvestorDoc = z.infer<typeof InvestorFile>;
export type PersonDoc = z.infer<typeof PersonFile>;
export type CategoryDoc = z.infer<typeof CategoriesFile>[number];
export type RolesDoc = z.infer<typeof RolesFile>;
export type NewsDoc = z.infer<typeof NewsFile>;
export type LeadsDoc = z.infer<typeof LeadsFile>;
export type SourceDoc = z.infer<typeof SourceDef>;

/** Key order for writing files, so diffs stay small and stable. */
export const STARTUP_KEY_ORDER = ["tier", "id", "name", "legal_name", "one_liner", "description", "category", "tags", "founded", "founded_basis", "hq", "stage", "status", "exit", "logo", "valuation_usd_m", "total_raised_usd_m", "links", "ats", "news_query", "last_verified", "source", "confidence", "found_via", "review", "field_sources", "people", "rounds", "programs", "headcount", "press", "sources"];
