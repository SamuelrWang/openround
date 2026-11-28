/**
 * Role index: a fixed job-function taxonomy and a deterministic classifier over the title and the ATS team.
 * No LLM, no network. Runs in collect:roles (stored on each role) and again at build time for roles stored
 * before the field existed. Rules are ordered; the first match wins.
 *
 * Matching order: the title's head (the part before ", " / " - " / "(" — "Software Engineer, Payments" → "Software Engineer"),
 * then the whole title, then the team. So "Recruiter, Engineering" is People and "Account Executive, Hardware" is Sales.
 */

export const ROLE_CATEGORIES = [
  "Engineering",
  "Hardware",
  "Data & AI",
  "Research",
  "Product",
  "Design",
  "Sales",
  "Marketing",
  "Customer Success",
  "Clinical",
  "Operations",
  "Finance",
  "People",
  "Legal",
  "Other",
] as const;
export type RoleCategory = (typeof ROLE_CATEGORIES)[number];

const R = (s: string) => new RegExp(s, "i");

/** Title rules, in priority order. */
const TITLE: [RoleCategory, RegExp][] = [
  ["People", R(String.raw`recruit|talent (acquisition|partner|sourc|lead|program)|\bsourcer\b|people (partner|operations|ops|business|team|lead|generalist|programs?)|\bhrbp\b|\bhr\b|human resources|\bpeople\b|total rewards|compensation|benefits|\bl&d\b|learning (and|&) development|employee (experience|relations)|workplace experience|chief people`)],
  ["Legal", R(String.raw`counsel|\blegal\b|paralegal|attorney|lawyer|\bpatent|intellectual property|contracts? (manager|administrator|specialist)|general counsel|privacy|regulatory affairs|compliance|\bgrc\b|ethics`)],
  ["Finance", R(String.raw`accountant|accounting|\bfinance\b|financial (analyst|planning|reporting|controller|operations|systems analyst)|controller|\btax\b|treasury|fp&a|payroll|\baudit(or)?\b|accounts? (payable|receivable)|bookkeep|billing (specialist|analyst)|\bcfo\b|investor relations|revenue accountant|procure-to-pay|\bstock (plan|admin)|equity (plan|admin)|corporate development|\bm&a\b|trader\b|trading|comptab`)],
  ["Product", R(String.raw`member of product|product manag|product owner|product lead|head of product|\bvp,? product|director,? product(?! design| market)|\bcpo\b|group product|product operations|\bpm\b|technical program manag|\btpm\b`)],
  ["Marketing", R(String.raw`marketing|\bbrand\b|content (strategist|writer|marketing|lead|manager|creator|designer|producer)|communications|\bcomms\b|public relations|\bpr\b|social media|community (manager|lead|builder)|demand gen|\bevents?\b (manager|marketing|lead|coordinator)|copywriter|\bseo\b|growth (manager|lead|marketer)|developer (relations|advocate|evangelist)|devrel|influencer|creative (director|strategist|producer)|\bcmo\b|\bpmm\b|lifecycle|editor\b|video (producer|editor)|storyteller|ambassador`)],
  ["Sales", R(String.raw`account executive|\bae\b|\bsales\b|\bsdr\b|\bbdr\b|business development|partnerships?|partner (manager|lead|director|development)|alliances|channel (manager|sales|partner)|go[- ]to[- ]market|\bgtm\b|solutions? (architect|engineer|consultant|specialist|lead|director|manager)|pre-?sales|customer engineer|deployment strategist|revenue (operations|ops|lead|leader)|\brevops\b|\bcro\b|account (director|manager|lead|strategist|development)|enterprise (account|sales|seller)|\bseller\b|commercial (lead|director|manager)|\bdeal desk|value engineer|field engineer, sales|inside sales|outbound|founding gtm|business development|government (affairs|relations|sales)|capture (manager|lead)|proposal (manager|writer|lead)|growth lead|leasing|\bbroker\b|underwriter|loan officer|mortgage|insurance agent|originat`)],
  ["Customer Success", R(String.raw`customer success|\bcsm\b|(customer|technical|product|it|member|client|tier [0-9]) support|support (engineer|specialist|agent|associate|representative|lead|manager|analyst)|customer (experience|care|service|operations|onboarding)|client (success|services|experience|onboarding)|\bimplementation|onboarding (specialist|manager|lead)|technical account manag|\btam\b|member (experience|services|advocate)|patient (experience|support|advocate|services|coordinator)|user operations|help ?desk|service desk|escalation|forward deployed`)],
  ["Clinical", R(String.raw`member of clinical|\bnurse\b|\brn\b|\blpn\b|\bnp\b|nurse practitioner|physician|\bmd\b|\bmd/do\b|\bd\.o\.|doctor|clinical (director|lead|manager|operations|pharmacist|specialist|nurse|educator|lead|quality|psychologist|supervisor|coordinator|associate|liaison|informatic)|clinician|therapist|pharmacist|pharmacy|medical (director|assistant|doctor|officer|science liaison|scribe)|care (coordinator|manager|navigator|team)|psychiatr|psycholog|counselor|\blcsw\b|\blmft\b|social worker|dietitian|nutritionist|health coach|dentist|dental|optometr|veterinar|midwife|doula|phlebotom|paramedic|\bemt\b|radiolog|sonograph|surgeon|anesthes|\bcna\b|caregiver|behavior (analyst|technician)|\bbcba\b|\brbt\b|speech|occupational therap|physical therap|chiropract|acupunct|\bcrna\b|\bpa-c\b|physician assistant|licensed (clinical|practical|vocational|professional|marriage|mental)|psychiatric`)],
  ["Hardware", R(String.raw`mechanical|electrical|\bhardware\b|manufactur|technician|assembler|assembly|machinist|\bcnc\b|welder|welding|fabricat|composites?|\bproduction (associate|operator|supervisor|lead|engineer|planner|technician|manager)|\bpcb\b|\bpcba\b|\brf\b|\basic\b|\bfpga\b|silicon|analog|mixed[- ]signal|design verification|physical design|\bdft\b|\bcpu\b|\bgpu (architect|design)|avionics|propulsion|structures? (engineer|analyst)|thermal|(?<!software )test (engineer|technician|operator|lead)|integration (and|&) test|\bi&t\b|\bmait\b|quality (engineer|inspector|technician|assurance engineer|manager|lead)|reliability engineer|process engineer|materials? (engineer|scientist)|metrolog|optical|photonic|laser|\boptics\b|battery|cell engineer|power electronics|harness|cable|tooling|industrial engineer|npi\b|\bdfm\b|supplier (quality|development)|\bsqe\b|quality control|\bqc\b|inspector|electrician|plumber|hvac|lineman|lineworker|millwright|maintenance (technician|mechanic|engineer)|mechanic|controls engineer|robotics (technician|engineer)|mechatronic|aerospace engineer|gnc|guidance|launch (engineer|operations)|vehicle (engineer|integration)|chip|semiconductor|wafer|lithograph|cleanroom|packaging engineer|\bsystems? (integration|test)`)],
  ["Design", R(String.raw`designer|\bdesign (lead|director|manager|system|ops|operations|intern)|head of design|\bux\b|\bui\b|user research|ux research|product design|brand design|visual design|motion design|illustrat|art director|\b3d artist|animator|creative (lead|designer)|interaction design|design engineer(?!,? (hardware|mechanical|electrical))`)],
  ["Research", R(String.raw`\bresearch(er)?\b|(?<!data )\bscientist\b|(?<!data )\bscience\b|postdoc|post-doctoral|phd|biolog|chemist|immunolog|bioinformatic|computational (biolog|chem)|genomic|protein|assay|\blab(oratory)? (associate|technician|manager|scientist)|research associate|principal investigator|toxicolog|pharmacolog|translational|preclinical|clinical (research|trial|development|scientist)|\bcra\b|biostatistic|epidemiolog|neuroscien|physicist|mathematician|interpretability|alignment|fellow`)],
  ["Data & AI", R(String.raw`machine learning|\bml\b|\bmlops\b|\bai\b|artificial intelligence|\bllm|nlp|computer vision|perception|deep learning|reinforcement learning|data (scientist|science|engineer|engineering|analyst|analytics|platform|infrastructure|architect|lead|manager|operations|annotat|labell?ing|specialist|quality)|analytics|business intelligence|\bbi\b|\bquant\b|quantitative|statistic|insights|model (training|evaluation)|\bevals?\b|prompt engineer|ai trainer|annotator|applied (ai|ml)|inference|training (infrastructure|engineer)|autonomy|motion planning|\bslam\b|localization engineer|sensor fusion`)],
  ["Engineering", R(String.raw`member of (the )?technical staff|\bmts\b|engineer|engineering|developer|\bdev\b|software|\bswe\b|devops|\bsre\b|site reliability|infrastructure|platform|security|\bsecops\b|architect|\bqa\b|quality assurance|\bsdet\b|front ?end|back ?end|full[- ]?stack|mobile|\bios\b|android|\bcto\b|firmware|embedded|programmer|coder|technical lead|tech lead|\bweb\b|cloud|kubernetes|database|\bdba\b|systems administrator|sysadmin|network|it (support|specialist|administrator|manager|engineer|operations|director|lead)|\bit\b|information technology|cyber|penetration|red team|blue team|threat|detection|soc analyst|game developer|blockchain|smart contract|solidity|protocol|cryptograph|compiler|kernel|distributed systems|\bgpu\b|cuda|hpc|\bvp,? engineering|head of engineering|founding engineer`)],
  ["Operations", R(String.raw`operations|\bops\b|supply chain|logistics|procure|sourcing|purchasing|\bbuyer\b|planner|planning|scheduler|facilities|facility|warehouse|fulfil+ment|inventory|materials? (handler|manager|coordinator)|shipping|receiving|fleet|driver|courier|delivery|dispatch|program manag|project manag|programs? (lead|director|coordinator)|project (lead|coordinator|engineer|director)|chief of staff|executive assistant|\bea\b|administrative|admin(istrator)?\b|office (manager|coordinator|assistant)|receptionist|coordinator|workplace|security (officer|guard|specialist)|physical security|strategy|strategic|business (analyst|operations)|\bcoo\b|\bceo\b|general manager|\bgm\b|site (lead|manager|director)|construction|superintendent|field (operations|service|technician)|install(er|ation)|\bsafety\b|\behs\b|environmental|sustainability|trust (and|&) safety|policy|risk|fraud|investigat|moderator|content (review|moderation)|\bkyc\b|\baml\b|real estate|energy (analyst|manager)|deployment|mission|crew|pilot|operator|flight|chef|cook|barista|server|host|hospitality`)],
  /** Generic catch-all: only after the team had its say. */
  ["Operations", R(String.raw`associate|specialist|manager|director|lead|intern|apprentice|vice president|\bvp\b|head of|chief|founder|executive|consultant|advisor|expert|analyst`)],
];

/** Team rules — only used when the title says nothing. ATS teams are noisy ("Hardware Operations : Supply Chain : …"), so the last segment is tried first. */
const TEAM: [RoleCategory, RegExp][] = [
  ["People", R(String.raw`people|talent|recruit|\bhr\b|human resources`)],
  ["Legal", R(String.raw`legal|compliance|regulatory|policy`)],
  ["Finance", R(String.raw`financ|accounting|treasury|\btax\b|\bg&a\b|general (&|and) admin`)],
  ["Marketing", R(String.raw`marketing|brand|communications|\bcomms\b|content|community|growth`)],
  ["Sales", R(String.raw`sales|revenue|\bgtm\b|go[- ]to[- ]market|business development|partnerships?|commercial|enterprise|customer engineering|solutions|field`)],
  ["Customer Success", R(String.raw`customer|support|success|member|patient|client|delivery`)],
  ["Clinical", R(String.raw`clinical|medical|care|nursing|pharmacy|health`)],
  ["Hardware", R(String.raw`hardware|manufactur|production|\bmfg\b|mechanical|electrical|asic|silicon|avionics|propulsion|\bmait\b|quality|test|integration|supply chain : product sourcing engineering|instrumentation`)],
  ["Design", R(String.raw`design(?! -)|\bux\b|creative`)],
  ["Research", R(String.raw`research|science|\br&d\b|lab|discovery|biology|chemistry|technical staff`)],
  ["Data & AI", R(String.raw`\bai\b|machine learning|\bml\b|data(?! cent)|analytics|autonomy|perception|applied ai`)],
  ["Product", R(String.raw`^product$|product management|^epd$`)],
  ["Engineering", R(String.raw`engineering|software|infrastructure|platform|security|\bit\b|technology|\btech\b|development|cloud|compute|architecture|\bepd\b|systems`)],
  ["Operations", R(String.raw`operations|\bops\b|supply|logistics|facilities|warehouse|fleet|programs?|deployments?|mission|strategy|administrat|business`)],
];

function head(title: string) {
  return title.split(/\s*,\s*|\s+[-–—|]\s+|\s*\(|\s*:\s+/)[0];
}

function first(rules: [RoleCategory, RegExp][], text: string): RoleCategory | null {
  if (!text) return null;
  for (const [cat, re] of rules) if (re.test(text)) return cat;
  return null;
}

/** The job function of a role. "Other" only when neither the title nor the team says anything. */
export function roleCategory(title: string, team = ""): RoleCategory {
  const t = title.trim();
  // The generic catch-all at the end of Operations ("manager", "lead", "intern"…) would beat the team; hold it back.
  const strict = TITLE.slice(0, -1);
  const h = head(t);
  const segs = team.split(/\s*:\s*|\s*\/\s*/).map((s) => s.trim()).filter(Boolean).reverse();
  return (
    first(strict, h) ??
    first(strict, t) ??
    segs.reduce<RoleCategory | null>((hit, seg) => hit ?? first(TEAM, seg), null) ??
    first(TITLE.slice(-1), t) ??
    "Other"
  );
}

// ——— Locations ———

const STATE = String.raw`(?:A[LKZR]|C[AOT]|D[EC]|FL|GA|HI|I[DLNA]|K[SY]|LA|M[EDAINSOT]|N[EVHJMYCD]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[TA]|W[AVIY])`;

const ALIAS: [RegExp, string][] = [
  [/^(sf|san francisco bay area|bay area|sf bay area|san francisco)$/i, "San Francisco"],
  [/^(nyc|new york city|new york|ny|manhattan|brooklyn)$/i, "New York"],
  [/^(washington,? d\.?c\.?|washington dc|dc|district of columbia)$/i, "Washington, DC"],
  [/^(la|los angeles)$/i, "Los Angeles"],
  [/^(bangalore|bengaluru)$/i, "Bengaluru"],
  [/^(us|usa|u\.s\.a?\.?|united states( of america)?|america)$/i, "United States"],
  [/^(uk|u\.k\.|united kingdom|england)$/i, "United Kingdom"],
];

function tidy(seg: string) {
  return seg
    .replace(/\((hq|headquarters|office|onsite|on-site|in[- ]office|hybrid)\)/gi, "")
    .replace(/\b(hq|hybrid|on-?site|in[- ]office|office)\b/gi, "")
    .replace(/\s+-\s+(us|usa|uk|eu)$/i, "")
    .replace(/^[\s,;:\-–—]+|[\s,;:\-–—]+$/g, "")
    .trim();
}

function label(seg: string): string | null {
  const s = tidy(seg);
  if (!s) return null;
  if (/remote|anywhere|distributed|work from home|wfh/i.test(s)) return "Remote";
  // "Washington, District of Columbia, United States" before the comma split eats it.
  if (/washington,?\s*(d\.?c\.?|district of columbia)/i.test(s)) return "Washington, DC";
  const city = s.split(/\s*,\s*/)[0].replace(/\s+/g, " ").trim();
  if (!city) return null;
  for (const [re, name] of ALIAS) if (re.test(city)) return name;
  return city.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\b(Of|And|De|Du|La)\b/g, (w) => w.toLowerCase());
}

/** Normalized places a role lists: "Remote", city names, or a country when no city is given. Multi-location strings split. */
export function roleLocations(location: string, remote = false): string[] {
  const out = new Set<string>();
  const raw = (location ?? "").trim();
  const parts = raw
    .split(new RegExp(String.raw`\s*[;|•]\s*|\s+or\s+|\s+/\s+|\s*\+\s*|(?<=,\s?${STATE}(?:\s+USA?)?),\s*(?:or\s+)?|(?<=\b(?:USA?|United States|Canada|Germany|France|United Kingdom|UK|India|Australia)),\s*`, "i"))
    .filter(Boolean);
  for (const p of parts) {
    const l = label(p);
    if (l) out.add(l);
  }
  if (remote) out.add("Remote");
  return [...out];
}
