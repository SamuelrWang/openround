/**
 * HQ text the way a reader expects it, normalised at render; the stored, sourced text is unchanged (and is what
 * filters and the MCP server match on). A US city stands alone ("San Francisco", never "San Francisco, CA" or
 * "San Francisco, California"); elsewhere "City, Country" ("London, UK", "Bengaluru, India"). Several places
 * ("New York and London") and anything unrecognised pass through as written.
 */
export function displayHq(hq: string): string {
  const raw = hq.trim().replace(/\s+/g, " ");
  if (!raw || /\s(and|&|\+)\s|[/;|]/i.test(raw)) return raw;
  const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return raw;
  const city = US_ALIAS[key(parts[0])] ?? parts[0];
  const rest = parts.slice(1).map(key);
  if (key(city) === "washington" && rest.includes("dc")) return "Washington, DC";
  if (!rest.length) {
    const country = CITY_COUNTRY[key(city)];
    return country ? `${city}, ${country}` : city;
  }
  const last = rest[rest.length - 1];
  if (US.has(last) || US_STATES.has(last)) return city;
  const country = CA_PROVINCES.has(last) ? "Canada" : (COUNTRY[last] ?? parts[parts.length - 1]);
  return CITY_STATES.has(key(city)) || key(city) === key(country) ? city : `${city}, ${country}`;
}

/** Lower case, no dots or ZIP codes: "D.C." → "dc", "CA 94107" → "ca". */
const key = (x: string) => x.toLowerCase().replace(/\d{5}(-\d{4})?/g, "").replace(/\./g, "").trim();

const US = new Set(["us", "usa", "united states", "united states of america"]);
const US_ALIAS: Record<string, string> = { "new york city": "New York", nyc: "New York", sf: "San Francisco" };
// prettier-ignore
const US_STATES = new Set([
  "al", "alabama", "ak", "alaska", "az", "arizona", "ar", "arkansas", "ca", "california", "co", "colorado", "ct", "connecticut",
  "de", "delaware", "fl", "florida", "ga", "georgia", "hi", "hawaii", "id", "idaho", "il", "illinois", "in", "indiana", "ia", "iowa",
  "ks", "kansas", "ky", "kentucky", "la", "louisiana", "me", "maine", "md", "maryland", "ma", "massachusetts", "mi", "michigan",
  "mn", "minnesota", "ms", "mississippi", "mo", "missouri", "mt", "montana", "ne", "nebraska", "nv", "nevada", "nh", "new hampshire",
  "nj", "new jersey", "nm", "new mexico", "ny", "new york", "nc", "north carolina", "nd", "north dakota", "oh", "ohio", "ok", "oklahoma",
  "or", "oregon", "pa", "pennsylvania", "ri", "rhode island", "sc", "south carolina", "sd", "south dakota", "tn", "tennessee",
  "tx", "texas", "ut", "utah", "vt", "vermont", "va", "virginia", "wa", "washington", "wv", "west virginia", "wi", "wisconsin",
  "wy", "wyoming", "dc",
]);
const CA_PROVINCES = new Set(["on", "ontario", "qc", "quebec", "québec", "bc", "british columbia", "ab", "alberta", "mb", "manitoba", "ns", "nova scotia", "nb", "new brunswick", "nl", "sk", "saskatchewan", "pe"]);
const COUNTRY: Record<string, string> = {
  "united kingdom": "UK",
  uk: "UK",
  england: "UK",
  scotland: "UK",
  wales: "UK",
  "great britain": "UK",
  "united arab emirates": "UAE",
  uae: "UAE",
  "the netherlands": "Netherlands",
  korea: "South Korea",
  "republic of korea": "South Korea",
  "hong kong sar": "Hong Kong",
  "czech republic": "Czechia",
};
const CITY_STATES = new Set(["singapore", "hong kong", "luxembourg", "monaco"]);
/** Cities often written alone, for "City, Country". Ambiguous names (Cambridge, Portland) are left out. */
// prettier-ignore
const CITY_COUNTRY: Record<string, string> = {
  london: "UK", oxford: "UK", edinburgh: "UK", manchester: "UK", bristol: "UK",
  paris: "France", lyon: "France", berlin: "Germany", munich: "Germany", hamburg: "Germany", frankfurt: "Germany", cologne: "Germany",
  amsterdam: "Netherlands", rotterdam: "Netherlands", eindhoven: "Netherlands", brussels: "Belgium", zurich: "Switzerland", zürich: "Switzerland",
  geneva: "Switzerland", lausanne: "Switzerland", vienna: "Austria", dublin: "Ireland", madrid: "Spain", barcelona: "Spain", lisbon: "Portugal",
  milan: "Italy", rome: "Italy", stockholm: "Sweden", oslo: "Norway", copenhagen: "Denmark", helsinki: "Finland", warsaw: "Poland",
  tallinn: "Estonia", prague: "Czechia", vilnius: "Lithuania", bucharest: "Romania", kyiv: "Ukraine", istanbul: "Turkey",
  "tel aviv": "Israel", jerusalem: "Israel", haifa: "Israel", herzliya: "Israel",
  toronto: "Canada", vancouver: "Canada", montreal: "Canada", montréal: "Canada", ottawa: "Canada", calgary: "Canada",
  "mexico city": "Mexico", "são paulo": "Brazil", "sao paulo": "Brazil", "rio de janeiro": "Brazil", "buenos aires": "Argentina",
  bogotá: "Colombia", bogota: "Colombia", medellín: "Colombia", medellin: "Colombia", santiago: "Chile", lima: "Peru",
  lagos: "Nigeria", nairobi: "Kenya", accra: "Ghana", cairo: "Egypt", "cape town": "South Africa", johannesburg: "South Africa",
  bengaluru: "India", bangalore: "India", mumbai: "India", "new delhi": "India", delhi: "India", gurugram: "India", gurgaon: "India",
  noida: "India", hyderabad: "India", pune: "India", chennai: "India",
  dubai: "UAE", "abu dhabi": "UAE", riyadh: "Saudi Arabia",
  tokyo: "Japan", osaka: "Japan", seoul: "South Korea", beijing: "China", shanghai: "China", shenzhen: "China", hangzhou: "China",
  taipei: "Taiwan", jakarta: "Indonesia", bangkok: "Thailand", "kuala lumpur": "Malaysia", manila: "Philippines", hanoi: "Vietnam",
  "ho chi minh city": "Vietnam", sydney: "Australia", melbourne: "Australia", auckland: "New Zealand",
};
