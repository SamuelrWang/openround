/**
 * Reads every YAML file under data/, parses it with the schemas in files.ts and checks references
 * across files. Used by the site at build time and by every script. Relative imports only.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { parse } from "yaml";
import type { z } from "zod";
import { hasFunding, isTopAccelerator, MIN_FOUNDED, signals } from "./inclusion";
import { BANNED, BANNED_PUBLISHER } from "./staging";
import { CandidatesFile, CategoriesFile, InvestorFile, LeadsFile, NewsFile, PersonFile, RolesFile, StartupFile, type CandidatesDoc, type CategoryDoc, type InvestorDoc, type LeadsDoc, type NewsDoc, type PersonDoc, type RolesDoc, type StartupDoc } from "./files";

export const DATA_DIR = "data";
/** The validated store as one JSON file (npm run data:snapshot), read by production servers instead of data/. */
export const SNAPSHOT = join(process.cwd(), ".data", "store.json");

export interface Store {
  categories: CategoryDoc[];
  investors: InvestorDoc[];
  people: PersonDoc[];
  startups: StartupDoc[];
  roles: RolesDoc[];
  news: NewsDoc[];
  leads: LeadsDoc[];
  candidates: CandidatesDoc[];
  /** Old startup slug → current slug (data/redirects.yaml). */
  redirects: Record<string, string>;
}

export interface Issue {
  file: string;
  path: string;
  message: string;
}

export function files(dir: string) {
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".yaml")).sort().map((f) => join(dir, f)) : [];
}

export function read<T>(file: string, schema: z.ZodType<T>, errors: Issue[]): T | null {
  let raw: unknown;
  try {
    raw = parse(readFileSync(file, "utf8"));
  } catch (e) {
    errors.push({ file, path: "", message: `not valid YAML: ${(e as Error).message.split("\n")[0]}` });
    return null;
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    for (const i of r.error.issues) errors.push({ file, path: i.path.join("."), message: i.message });
    return null;
  }
  return r.data;
}

export function loadStore(root = process.cwd(), opts: { strict?: boolean } = {}): { store: Store; errors: Issue[]; warnings: Issue[] } {
  const dir = join(root, DATA_DIR);
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const many = <T>(sub: string, schema: z.ZodType<T>) => files(join(dir, sub)).map((f) => ({ f, d: read(f, schema, errors) })).filter((x): x is { f: string; d: T } => x.d !== null);

  const categories = read(join(dir, "categories.yaml"), CategoriesFile, errors) ?? [];
  const investors = many("investors", InvestorFile);
  const people = many("people", PersonFile);
  const startups = many("startups", StartupFile);
  const roles = many("roles", RolesFile);
  const news = many("news", NewsFile);
  const leads = many("leads", LeadsFile);
  const candidates = many("candidates", CandidatesFile);
  const redirectsPath = join(dir, "redirects.yaml");
  const redirects: Record<string, string> = existsSync(redirectsPath) ? ((parse(readFileSync(redirectsPath, "utf8")) as Record<string, string> | null) ?? {}) : {};

  const err = (file: string, path: string, message: string) => errors.push({ file, path, message });
  const cats = new Set(categories.map((c) => c.id));
  const invById = new Map(investors.map((x) => [x.d.id, x.d]));
  const ids = new Set<string>();
  const names = new Map<string, { f: string; tier: string; site?: string }>();
  const webHost = (u?: string) => (u ? u.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, "") : undefined);

  const personById = new Map(people.map((x) => [x.d.id, x.d]));
  const archivedIds = new Set(files(join(dir, "archive", "startups")).map((f) => basename(f, ".yaml")));
  /** Every fact's source key must exist; every source should be cited. */
  function citations(f: string, sources: Record<string, unknown>, keys: [string, string][]) {
    const used = new Set(keys.map(([, k]) => k));
    for (const [path, k] of keys) if (!sources[k]) err(f, path, `source "${k}" is not a key in sources`);
    for (const k of Object.keys(sources)) if (!used.has(k)) warnings.push({ file: f, path: `sources.${k}`, message: "not cited by any fact" });
  }

  const logoExists = (f: string, l?: { file: string }) => l && !existsSync(join(root, "public", l.file)) && err(f, "logo.file", `public/${l.file} is missing; run npm run collect:logos`);
  for (const { f, d } of investors) {
    logoExists(f, d.logo);
    if (basename(f, ".yaml") !== d.id) err(f, "id", `must match the file name (${basename(f, ".yaml")})`);
    if (personById.has(d.id)) err(f, "id", `"${d.id}" is also a person id; ids must be unique across investors and people`);
    if (d.thesis) d.thesis.categories.forEach((c, i) => cats.has(c) || err(f, `thesis.categories.${i}`, `"${c}" is not in data/categories.yaml`));
    if ((d.program || d.batches.length) && !["accelerator", "incubator", "studio"].includes(d.type)) err(f, "program", "only accelerators, incubators and studios have programs");
    citations(f, d.sources, [["source", d.source], ...(d.thesis ? [["thesis.source", d.thesis.source] as [string, string]] : []), ...d.funds.map((x, i) => [`funds.${i}.source`, x.source] as [string, string]), ...(d.program ? [["program.source", d.program.source] as [string, string]] : []), ...d.batches.map((x, i) => [`batches.${i}.source`, x.source] as [string, string]), ...(d.tier_source ? [["tier_source", d.tier_source] as [string, string]] : []), ...Object.entries(d.field_sources ?? {}).map(([k, v]) => [`field_sources.${k}`, v] as [string, string]), ...(d.pitch ? [["pitch.source", d.pitch.source] as [string, string]] : []), ...d.programs.map((x, i) => [`programs.${i}.source`, x.source] as [string, string])]);
    if (d.reputation_tier === 1 && !d.tier_source) err(f, "tier_source", "tier 1 needs the ranking page as tier_source");
  }

  for (const { f, d } of people) {
    if (basename(f, ".yaml") !== d.id) err(f, "id", `must match the file name (${basename(f, ".yaml")})`);
    d.affiliations.forEach((a, i) => invById.has(a.investor) || err(f, `affiliations.${i}.investor`, `"${a.investor}" has no file in data/investors/`));
    citations(f, d.sources, [["source", d.source], ...Object.entries(d.field_sources ?? {}).map(([k, v]) => [`field_sources.${k}`, v] as [string, string]), ...d.experience.map((x, i) => [`experience.${i}.source`, x.source] as [string, string]), ...d.education.map((x, i) => [`education.${i}.source`, x.source] as [string, string]), ...d.affiliations.map((x, i) => [`affiliations.${i}.source`, x.source] as [string, string])]);
  }

  for (const { f, d } of startups) {
    logoExists(f, d.logo);
    if (basename(f, ".yaml") !== d.id) err(f, "id", `must match the file name (${basename(f, ".yaml")})`);
    if (ids.has(d.id)) err(f, "id", `duplicate startup id "${d.id}"`);
    ids.add(d.id);
    const n = d.name.toLowerCase();
    const site = webHost(d.links.website);
    const other = names.get(n);
    // Same name + same website = duplicate entry (error). Same name, different websites = different companies
    // sharing a name (Scout, Vouch…): allowed, flagged for review.
    if (other && site && other.site === site) err(f, "name", `same name and website as ${other.f}`);
    else if (other) warnings.push({ file: f, path: "name", message: `same name as ${other.f}` });
    names.set(n, { f, tier: d.tier, site });
    if (!cats.has(d.category)) err(f, "category", `"${d.category}" is not in data/categories.yaml`);

    const used = new Set<string>();
    const cite = (path: string, key: string) => {
      used.add(key);
      if (!d.sources[key]) err(f, path, `source "${key}" is not a key in sources`);
    };
    cite("source", d.source);
    if (d.exit) cite("exit.source", d.exit.source);
    for (const [field, k] of Object.entries(d.field_sources ?? {})) cite(`field_sources.${field}`, k);
    d.people.forEach((p, i) => {
      cite(`people.${i}.source`, p.source);
      if (!personById.has(p.person)) err(f, `people.${i}.person`, `"${p.person}" has no file in data/people/`);
    });
    d.programs.forEach((p, i) => {
      cite(`programs.${i}.source`, p.source);
      const inv = invById.get(p.program);
      if (!inv) err(f, `programs.${i}.program`, `"${p.program}" has no file in data/investors/`);
      else if (inv.type !== "accelerator" && inv.type !== "incubator" && !isTopAccelerator(inv.id)) err(f, `programs.${i}.program`, `${inv.name} is a ${inv.type}, not an accelerator or incubator`);
    });
    d.headcount.forEach((h, i) => cite(`headcount.${i}.source`, h.source));
    const seenRounds = new Set<string>();
    d.rounds.forEach((r, i) => {
      cite(`rounds.${i}.source`, r.source);
      const key = `${r.round} ${r.date}`;
      if (seenRounds.has(key)) err(f, `rounds.${i}`, `duplicate round ${key}`);
      seenRounds.add(key);
      [...r.leads, ...r.investors].forEach((id) => invById.has(id) || personById.has(id) || err(f, `rounds.${i}`, `"${id}" has no file in data/investors/ or data/people/`));
      const both = r.leads.filter((x) => r.investors.includes(x));
      if (both.length) err(f, `rounds.${i}`, `${both.join(", ")} listed as both lead and investor`);
      if (r.valuation_usd_m !== undefined && !r.valuation_basis) err(f, `rounds.${i}.valuation_basis`, "say pre or post");
    });
    for (const k of Object.keys(d.sources)) if (!used.has(k)) warnings.push({ file: f, path: `sources.${k}`, message: "not cited by any fact" });
    if (d.tier !== "discovered" && !d.people.some((p) => p.founder)) warnings.push({ file: f, path: "people", message: "no founder listed" });

    if (d.tier === "discovered") {
      if (!d.found_via?.length) err(f, "found_via", "a discovered startup needs at least one found_via page");
      continue;
    }
    if (!d.description) warnings.push({ file: f, path: "description", message: "tracked without a description (needs description)" });
    if (!d.stage) err(f, "stage", "required for tracked startups");

    // Inclusion rules (CONTRIBUTING.md › Inclusion)
    if (d.founded !== undefined && d.founded < MIN_FOUNDED) err(f, "founded", `${d.founded} is before ${MIN_FOUNDED}; not eligible`);
    if (!hasFunding(d)) err(f, "rounds", "at least one sourced round (or a top-accelerator program) is required");
    if (!signals(d, invById).length) err(f, "rounds", "no inclusion signal: needs ≥ $5M with an institutional investor, a top accelerator, or press from a recognised outlet");
    const exited = d.status !== "active";
    if (exited && !d.exit) err(f, "exit", `status ${d.status} needs exit: { date, note, source }`);
    if (!exited && (d.stage === "Public" || d.stage === "Acquired")) err(f, "status", `stage ${d.stage} but status active`);
  }

  for (const { f, d } of candidates) {
    if (!cats.has(d.category)) err(f, "category", `"${d.category}" is not in data/categories.yaml`);
    if (basename(f, ".yaml") !== d.category) err(f, "category", "must match the file name");
    d.items.forEach((c, i) => {
      if (c.decision === "included" && (!c.startup || !(ids.has(c.startup) || archivedIds.has(c.startup)))) err(f, `items.${i}.startup`, `included candidate needs a startup id that exists in data/startups/`);
    });
  }

  for (const [from, to] of Object.entries(redirects)) {
    if (!ids.has(String(to))) err(redirectsPath, from, `redirects to "${to}", which has no file in data/startups/`);
    if (ids.has(String(from))) err(redirectsPath, from, "is a live startup id; a redirect would hide it");
  }

  // Rule Zero: nothing from memory. Every source names a real page; nothing reads as estimated or inferred.
  const strictOr = (f: string, path: string, message: string) => (opts.strict ? err(f, path, message) : warnings.push({ file: f, path, message }));
  const sourceMaps: [string, Record<string, { url: string; title: string; publisher?: string }>][] = [
    ...startups.map((x) => [x.f, x.d.sources] as [string, Record<string, { url: string; title: string; publisher?: string }>]),
    ...investors.map((x) => [x.f, x.d.sources] as [string, Record<string, { url: string; title: string; publisher?: string }>]),
    ...people.map((x) => [x.f, x.d.sources] as [string, Record<string, { url: string; title: string; publisher?: string }>]),
  ];
  for (const [f, map] of sourceMaps)
    for (const [k, s] of Object.entries(map)) {
      if (s.publisher && BANNED_PUBLISHER.test(s.publisher.trim())) err(f, `sources.${k}.publisher`, `"${s.publisher}" is not a page; Rule Zero needs the page the fact came from`);
      if (BANNED.test(s.title)) strictOr(f, `sources.${k}.title`, `"${s.title}" reads as not sourced from a page (Rule Zero)`);
    }
  for (const { f, d } of startups.filter((x) => x.d.tier !== "discovered")) {
    if (d.founded === undefined) strictOr(f, "founded", "no sourced founding year (Rule Zero: leave empty and log deferred if no page states it)");
    if (d.confidence === "low") strictOr(f, "confidence", "low-confidence profile; verify against a page");
  }
  for (const { f, d } of candidates)
    d.items.forEach((c, i) => {
      if (BANNED.test(c.reason)) strictOr(f, `items.${i}.reason`, `"${c.reason}" reads as not sourced (Rule Zero)`);
      if (c.decision !== "included" && !c.source_url) strictOr(f, `items.${i}.source_url`, `${c.decision} "${c.name}" needs the page that shows the reason`);
    });

  for (const [label, list] of [["roles", roles], ["news", news], ["leads", leads]] as const)
    for (const { f, d } of list) {
      if (!ids.has(d.startup)) err(f, "startup", `"${d.startup}" has no file in data/startups/`);
      if (basename(f, ".yaml") !== d.startup) err(f, "startup", `must match the file name in data/${label}/`);
    }

  return {
    store: { categories, investors: investors.map((x) => x.d), people: people.map((x) => x.d), startups: startups.map((x) => x.d), roles: roles.map((x) => x.d), news: news.map((x) => x.d), leads: leads.map((x) => x.d), candidates: candidates.map((x) => x.d), redirects },
    errors,
    warnings,
  };
}

export const formatIssue = (i: Issue) => `${relative(process.cwd(), i.file)}${i.path ? ` › ${i.path}` : ""}: ${i.message}`;

