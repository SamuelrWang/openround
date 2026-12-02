/**
 * Staging format for the research pipeline (Rule Zero: nothing from memory).
 * LLM agents write ONLY files under data/_staging/<run-id>/<agent>.json in this shape;
 * `npm run data:merge <run-id>` is the single writer into data/.
 *
 * Every fact carries the page it came from: { value, source_url, retrieved, confidence, quote? }.
 * Jobs: discover (candidates for a category), enrich-funding, enrich-people, verify.
 */
import { z } from "zod";
import { LEAD_STYLES, PROGRAM_KINDS } from "./files";
import { CANDIDATE_DECISIONS, CONFIDENCE, INVESTOR_TYPES, NEWS_TYPES, ROUND_TYPES, SOURCE_KINDS, STARTUP_STAGES, STARTUP_STATUS, VALUATION_BASIS } from "./schema";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const date = z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/, "YYYY-MM-DD, YYYY-MM or YYYY");
const url = z.url({ protocol: /^https?$/ });
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** A note for the verify pass (doubt, contradiction, ownership question). Merge appends it to the startup's
 *  `review` list; it never renders on the site. Never put these in a description, one-liner or quote. */
export const StagedNote = z.strictObject({ text: z.string().min(1).max(300), source_url: url.optional() });
const notes = z.array(StagedNote).optional().describe("Verify notes: doubts, contradictions, things to re-check. Go to review, never shown");

/** Where a fact came from: a page the agent opened. */
export const Provenance = {
  notes,
  source_url: url.describe("The page you opened that states this fact"),
  source_title: z.string().optional(),
  publisher: z.string().optional().describe("e.g. TechCrunch, Reuters, the company name"),
  source_kind: z.enum(SOURCE_KINDS).optional().describe("company (its own site/blog) · press · registry (SEC) · database (YC, Crunchbase) · manual"),
  published: date.optional(),
  retrieved: day.describe("The day you opened the page"),
  confidence: z.enum(CONFIDENCE).describe("high: company, lead investor or filing states it · medium: one press article, database or search snippet · low: not allowed in staging"),
  quote: z.string().max(400).optional().describe("The sentence on the page that states the fact"),
};

export const fact = <T extends z.ZodType>(value: T) => z.strictObject({ value, ...Provenance });

/** An investor or person named in a round, resolved to an id at merge time. */
export const PartyRef = z.strictObject({
  name: z.string().min(1),
  kind: z.enum(["org", "person"]).describe("org = fund, corporate, accelerator…; person = an individual investing personally"),
  type: z.enum(INVESTOR_TYPES).optional().describe("For orgs"),
  website: url.optional(),
  linkedin: url.optional(),
});

export const StagedRound = z.strictObject({
  round: z.enum(ROUND_TYPES),
  date,
  amount_usd_m: z.number().nonnegative().optional(),
  valuation_usd_m: z.number().nonnegative().optional(),
  valuation_basis: z.enum(VALUATION_BASIS).optional(),
  leads: z.array(PartyRef).default([]),
  investors: z.array(PartyRef).default([]),
  ...Provenance,
});

export const StagedPerson = z.strictObject({
  name: z.string().min(1),
  role: z.string().min(1),
  founder: z.boolean().describe("true only when a page calls them a founder or co-founder; otherwise false"),
  ...Provenance,
  linkedin: fact(url).optional().describe("Only a profile URL linked from a page you opened (company team page, personal site); never guessed"),
  x: fact(url).optional(),
  location: fact(z.string()).optional(),
});

export const StagedStartup = z.strictObject({
  /** Existing startup id, or the slug to create. */
  id: slug,
  name: z.string().min(1),
  notes,
  fields: z
    .strictObject({
      legal_name: fact(z.string()).optional(),
      website: fact(url).optional(),
      one_liner: fact(z.string().max(90)).optional(),
      description: fact(z.string()).optional().describe("Two short factual paragraphs separated by a blank line: what they build, then verifiable milestones. From the company site or press; no marketing words"),
      category: fact(slug).optional(),
      tags: fact(z.array(z.string())).optional(),
      founded: fact(z.number().int()).optional(),
      hq: fact(z.string()).optional(),
      stage: fact(z.enum(STARTUP_STAGES)).optional(),
      status: fact(z.enum(STARTUP_STATUS)).optional(),
      valuation_usd_m: fact(z.number().nonnegative()).optional(),
      total_raised_usd_m: fact(z.number().nonnegative()).optional(),
      careers: fact(url).optional(),
      x: fact(url).optional(),
      linkedin: fact(url).optional(),
      github: fact(url).optional(),
      youtube: fact(url).optional(),
    })
    .default({}),
  rounds: z.array(StagedRound).default([]),
  people: z.array(StagedPerson).default([]),
  programs: z.array(z.strictObject({ program: PartyRef, batch: z.string().optional(), year: z.number().int().optional(), ...Provenance })).default([]),
  headcount: z.array(z.strictObject({ count: z.number().int().positive(), date, ...Provenance })).default([]).describe("Employee count as a page states it, dated"),
  press: z
    .array(z.strictObject({ date, headline: z.string().min(1), outlet: z.string().optional(), url, type: z.enum(NEWS_TYPES), retrieved: day }))
    .default([])
    .describe("Company announcements, features, podcasts, videos about this company; each URL opened"),
});

/** One firm (VC, CVC, accelerator…) in data/investors, enriched by job enrich-firm. `id` must be an existing investor id. */
export const StagedFirm = z.strictObject({
  id: slug,
  name: z.string().min(1),
  notes,
  fields: z
    .strictObject({
      website: fact(url).optional(),
      type: fact(z.enum(INVESTOR_TYPES)).optional(),
      one_liner: fact(z.string().max(120)).optional(),
      description: fact(z.string()).optional().describe("One or two short factual paragraphs separated by a blank line, from the firm's site; no marketing words"),
      hq: fact(z.string()).optional(),
      offices: fact(z.array(z.string())).optional(),
      founded: fact(z.number().int()).optional(),
      aum_usd_m: fact(z.number().nonnegative()).optional(),
      x: fact(url).optional(),
      linkedin: fact(url).optional(),
      portfolio_url: fact(url).optional(),
    })
    .default({}),
  thesis: z
    .strictObject({
      stages: z.array(z.enum(ROUND_TYPES)).default([]),
      check_min_usd_m: z.number().nonnegative().optional(),
      check_max_usd_m: z.number().nonnegative().optional(),
      sweet_spot: z.string().optional(),
      lead_style: z.enum(LEAD_STYLES).optional(),
      sectors: z.array(z.string()).default([]),
      geography: z.string().optional(),
      ...Provenance,
    })
    .optional(),
  pitch: z.strictObject({ how: z.string().min(1), url: url.optional(), ...Provenance }).optional(),
  funds: z.array(z.strictObject({ name: z.string().min(1), vintage: z.number().int().optional(), size_usd_m: z.number().nonnegative().optional(), focus: z.string().optional(), ...Provenance })).default([]),
  programs: z
    .array(z.strictObject({ name: z.string().min(1), kind: z.enum(PROGRAM_KINDS), about: z.string().min(1).max(160), terms: z.string().optional(), length: z.string().optional(), cohort: z.string().optional(), deadline: z.string().optional(), url: url.optional(), ...Provenance }))
    .default([]),
  team: z
    .array(z.strictObject({ name: z.string().min(1), role: z.string().min(1), focus: z.string().optional(), ...Provenance, linkedin: fact(url).optional(), x: fact(url).optional() }))
    .default([])
    .describe("Partners and investing team as the firm's own team page lists them"),
});

export const StagedCandidate = z.strictObject({
  name: z.string().min(1),
  website: url.optional(),
  decision: z.enum(CANDIDATE_DECISIONS),
  reason: z.string().min(1),
  ...Provenance,
});

export const StagedCheck = z.strictObject({
  /** File and fact, e.g. "startups/modal.yaml#rounds[Series D 2026-10-14]" or "startups/modal.yaml#founded". */
  target: z.string().min(1),
  verdict: z.enum(["confirmed", "contradicted", "unreachable", "not-stated"]),
  ...Provenance,
  correction: z.unknown().optional().describe("When contradicted: the value the page states"),
});

export const StagingFile = z.strictObject({
  run: z.string().regex(/^[a-z0-9-]+$/),
  agent: z.string().min(1),
  job: z.enum(["discover", "enrich-funding", "enrich-people", "enrich-firm", "verify"]),
  category: slug.optional(),
  created: day,
  candidates: z.array(StagedCandidate).default([]),
  startups: z.array(StagedStartup).default([]),
  checks: z.array(StagedCheck).default([]),
  firms: z.array(StagedFirm).default([]),
});

export type StagingDoc = z.infer<typeof StagingFile>;
export type StagedFact<T> = { value: T } & { source_url: string; source_title?: string; publisher?: string; published?: string; retrieved: string; confidence: "high" | "medium" | "low"; quote?: string };

/** Words that betray a fact not taken from a page (Rule Zero). Checked in source publishers, source titles and candidate reasons. */
export const BANNED = /\b(from memory|model knowledge|my knowledge|inferred|estimated by|our estimate|guess(ed)?|assumed|unverified recollection)\b/i;
/** A publisher or kind that names no real page. */
export const BANNED_PUBLISHER = /^(memory|model|llm|ai|estimate|inferred|unknown|n\/a|none)$/i;
