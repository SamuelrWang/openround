/**
 * Region for the category filter, derived from a startup's HQ text. Not a stored fact: it only groups
 * the sourced HQ. Unmatched text is "Other"; no HQ is "Unknown".
 */
export const REGIONS = ["North America", "Europe", "Israel", "Asia", "Other", "Unknown"] as const;
export type Region = (typeof REGIONS)[number];

/** The region filter's chips. The value is the bucket name (it is what the URL holds); the label is what readers see. */
const REGION_LABEL: Partial<Record<Region, string>> = { Other: "Rest of world", Unknown: "HQ unknown" };
export const REGION_OPTIONS = REGIONS.map((value) => ({ value, label: REGION_LABEL[value] ?? value }));

const RULES: [Region, RegExp][] = [
  ["Israel", /\b(israel|tel aviv|jerusalem|haifa|herzliya|petah tikva|ramat gan|ra'anana|raanana)\b/i],
  [
    "North America",
    /\b(united states|usa|u\.s\.|canada|mexico|california|texas|massachusetts|new york|washington|florida|colorado|illinois|georgia|virginia|nevada|oregon|utah|arizona|pennsylvania|michigan|ohio|north carolina|minnesota|new jersey|maryland|tennessee|missouri|wisconsin|connecticut|delaware|ontario|quebec|british columbia|alberta|san francisco|bay area|silicon valley|palo alto|mountain view|menlo park|redwood city|san mateo|san jose|santa clara|sunnyvale|cupertino|fremont|oakland|berkeley|emeryville|alameda|burlingame|brisbane, ca|south san francisco|los angeles|el segundo|torrance|long beach|redondo beach|irvine|costa mesa|santa monica|san diego|seattle|bellevue|redmond|boston|cambridge, ma|somerville|waltham|natick|devens|austin|dallas|houston|denver|boulder|centennial|chicago|atlanta|miami|pittsburgh|arlington|reston|manassas|washington, dc|washington, d\.c\.|las vegas|reno|carson city|albuquerque|phoenix|salt lake|portland|nashville|detroit|columbus|knoxville|huntsville|toronto|vancouver|montreal|waterloo|ottawa|calgary|new haven|princeton|philadelphia|baltimore|raleigh|durham|minneapolis|st\. louis|kansas city|brooklyn|hoboken|stamford|ann arbor|sacramento|fresno|tucson|boise|colorado springs|madison)\b/i,
  ],
  [
    "Europe",
    /\b(united kingdom|uk|england|scotland|wales|ireland|london|cambridge, uk|oxford|manchester|edinburgh|bristol|reading|kent|harwell|dublin|france|paris|lyon|germany|berlin|munich|hamburg|frankfurt|cologne|freiburg|metzingen|stuttgart|netherlands|amsterdam|eindhoven|rotterdam|delft|belgium|brussels|switzerland|zurich|geneva|lausanne|austria|vienna|sweden|stockholm|norway|oslo|denmark|copenhagen|finland|helsinki|spain|madrid|barcelona|portugal|lisbon|italy|milan|rome|poland|warsaw|estonia|tallinn|czech|prague|lithuania|vilnius|romania|bucharest|ukraine|kyiv|greece|athens|luxembourg)\b/i,
  ],
  [
    "Asia",
    /\b(china|beijing|shanghai|shenzhen|hangzhou|suzhou|chengdu|guangzhou|hong kong|taiwan|taipei|japan|tokyo|osaka|korea|seoul|singapore|india|bengaluru|bangalore|mumbai|delhi|gurugram|gurgaon|hyderabad|pune|chennai|indonesia|jakarta|vietnam|hanoi|ho chi minh|thailand|bangkok|malaysia|kuala lumpur|philippines|manila|uae|dubai|abu dhabi|saudi|riyadh)\b/i,
  ],
  // Regions without their own filter, so "Sydney and San Francisco" still goes by the first place named.
  [
    "Other",
    /\b(australia|sydney|new zealand|auckland|brazil|são paulo|sao paulo|rio de janeiro|argentina|buenos aires|chile|colombia|bogota|medellin|nigeria|lagos|kenya|nairobi|south africa|cape town|johannesburg|egypt|ghana|accra|morocco|turkey|istanbul)\b/i,
  ],
];

export function regionOf(hq: string | undefined | null): Region {
  if (!hq?.trim()) return "Unknown";
  // "Silicon Valley and Paris": the first place named wins.
  let best: { region: Region; at: number } | null = null;
  for (const [region, re] of RULES) {
    const m = hq.match(re);
    if (m && m.index !== undefined && (!best || m.index < best.at)) best = { region, at: m.index };
  }
  return best?.region ?? "Other";
}
