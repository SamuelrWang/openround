/** Fictional companies and investors for the playground. No real company is named. */
import type { Company, Round } from "@/design/ui-blocks";

function series(seed: number, n: number, drift: number) {
  let x = seed;
  let v = 40;
  return Array.from({ length: n }, () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    v = Math.max(4, v + drift + ((x / 2147483648) - 0.5) * 12);
    return Math.round(v);
  });
}

const I = {
  northgate: { name: "Northgate Ventures", hue: "ink" as const },
  parcel: { name: "Parcel Capital", hue: "coral" as const },
  lowtide: { name: "Lowtide Partners", hue: "sky" as const },
  arbor: { name: "Arbor Fund", hue: "green" as const },
  signal: { name: "Signal Hill", hue: "black" as const },
  meridian: { name: "Meridian Seed", hue: "pink" as const },
  kestrel: { name: "Kestrel Capital", hue: "well" as const },
  outpost: { name: "Outpost VC", hue: "ink" as const },
};

export const COMPANIES: Company[] = [
  { id: "lumenwork", name: "Lumenwork", hue: "ink", sector: "Inference", city: "San Francisco", stage: "Series B", raised: 182, lastRound: { amount: 120, date: "Oct 2026" }, valuation: 1400, headcount: 146, growth: 38.2, trend: series(3, 16, 3), investors: [I.northgate, I.signal, I.parcel, I.arbor, I.kestrel], watched: true },
  { id: "kiln", name: "Kiln Compute", hue: "black", sector: "Compute", city: "Austin", stage: "Series C", raised: 640, lastRound: { amount: 400, date: "Sep 2026" }, valuation: 5200, headcount: 410, growth: 21.4, trend: series(11, 16, 2), investors: [I.signal, I.outpost, I.lowtide] },
  { id: "synapse-forge", name: "Synapse Forge", hue: "coral", sector: "Neurotech", city: "Boston", stage: "Series A", raised: 48, lastRound: { amount: 36, date: "Aug 2026" }, valuation: 260, headcount: 52, growth: 17.9, trend: series(5, 16, 1.5), investors: [I.meridian, I.arbor] , watched: true },
  { id: "halyard", name: "Halyard Robotics", hue: "sky", sector: "Robotics", city: "Pittsburgh", stage: "Series B", raised: 155, lastRound: { amount: 90, date: "Jun 2026" }, valuation: 980, headcount: 188, growth: 9.6, trend: series(8, 16, 0.6), investors: [I.kestrel, I.northgate, I.outpost, I.parcel] },
  { id: "verdance", name: "Verdance Bio", hue: "green", sector: "Bio", city: "San Diego", stage: "Seed", raised: 14, lastRound: { amount: 11, date: "Nov 2026" }, headcount: 19, growth: 46.0, trend: series(21, 16, 2.5), investors: [I.meridian, I.lowtide] },
  { id: "fennic", name: "Fennic Fusion", hue: "ink", sector: "Energy", city: "Seattle", stage: "Series D+", raised: 1320, lastRound: { amount: 650, date: "Jul 2026" }, valuation: 9800, headcount: 620, growth: 6.1, trend: series(2, 16, 0.4), investors: [I.signal, I.northgate, I.kestrel, I.parcel, I.arbor, I.outpost] },
  { id: "rampart", name: "Rampart Systems", hue: "black", sector: "Defense", city: "Arlington", stage: "Series C", raised: 410, lastRound: { amount: 250, date: "May 2026" }, valuation: 3100, headcount: 352, growth: 12.3, trend: series(13, 16, 1), investors: [I.outpost, I.signal] },
  { id: "ledgerline", name: "Ledgerline", hue: "pink", sector: "Fintech", city: "New York", stage: "Series A", raised: 31, lastRound: { amount: 24, date: "Mar 2026" }, valuation: 150, headcount: 64, growth: -4.8, trend: series(17, 16, -0.9), investors: [I.parcel, I.lowtide, I.meridian] },
  { id: "quanta-mesh", name: "Quanta Mesh", hue: "well", sector: "Compute", city: "Toronto", stage: "Seed", raised: 9, lastRound: { amount: 9, date: "Oct 2026" }, headcount: 12, growth: 33.3, trend: series(29, 16, 2), investors: [I.meridian] },
  { id: "mirelle", name: "Mirelle AI", hue: "coral", sector: "Inference", city: "London", stage: "Series A", raised: 62, lastRound: { amount: 50, date: "Sep 2026" }, valuation: 420, headcount: 71, growth: 28.7, trend: series(31, 16, 2.2), investors: [I.northgate, I.arbor] },
  { id: "cortex-arc", name: "Cortex Arc", hue: "sky", sector: "Neurotech", city: "Zurich", stage: "Pre-seed", raised: 3, lastRound: { amount: 3, date: "Oct 2026" }, headcount: 6, growth: 50.0, trend: series(37, 16, 1.4), investors: [I.meridian, I.kestrel] },
  { id: "basalt", name: "Basalt Grid", hue: "green", sector: "Energy", city: "Denver", stage: "Series B", raised: 120, lastRound: { amount: 75, date: "Apr 2026" }, valuation: 700, headcount: 133, growth: -2.1, trend: series(41, 16, -0.4), investors: [I.lowtide, I.arbor, I.parcel] },
  { id: "orbitline", name: "Orbitline", hue: "ink", sector: "Defense", city: "Los Angeles", stage: "Series A", raised: 44, lastRound: { amount: 30, date: "Feb 2026" }, valuation: 230, headcount: 58, growth: 14.0, trend: series(43, 16, 1), investors: [I.outpost, I.kestrel] },
  { id: "tidepool", name: "Tidepool Labs", hue: "pink", sector: "Bio", city: "Cambridge", stage: "Series C", raised: 290, lastRound: { amount: 160, date: "Jan 2026" }, valuation: 1900, headcount: 240, growth: 4.4, trend: series(47, 16, 0.3), investors: [I.arbor, I.signal, I.northgate, I.meridian] },
];

export const SECTORS = [
  { name: "Inference", companies: 214, capital: "$18.4B", raw: 18.4, delta: 41.2, tone: "ink" as const },
  { name: "Compute", companies: 162, capital: "$22.1B", raw: 22.1, delta: 27.5, tone: "accent" as const },
  { name: "Energy", companies: 131, capital: "$9.6B", raw: 9.6, delta: 12.8, tone: "ink2" as const },
  { name: "Defense", companies: 98, capital: "$7.3B", raw: 7.3, delta: 33.1, tone: "ink3" as const },
  { name: "Bio", companies: 240, capital: "$6.8B", raw: 6.8, delta: -5.4, tone: "tint" as const },
  { name: "Robotics", companies: 118, capital: "$5.2B", raw: 5.2, delta: 18.6, tone: "well" as const },
  { name: "Neurotech", companies: 57, capital: "$1.9B", raw: 1.9, delta: 64.0, tone: "well" as const },
  { name: "Fintech", companies: 305, capital: "$4.4B", raw: 4.4, delta: -11.2, tone: "well" as const },
];

export const deals = (seed: number) => series(seed, 32, 0.6);

export const ROUNDS: Round[] = [
  { stage: "Announced", date: "Dec 2026", amount: 300, lead: "Signal Hill", others: 0 },
  { stage: "Series B", date: "Oct 2026", amount: 120, lead: "Northgate Ventures", others: 4 },
  { stage: "Series A", date: "Jan 2026", amount: 42, lead: "Parcel Capital", others: 2 },
  { stage: "Seed", date: "Mar 2025", amount: 14, lead: "Meridian Seed", others: 3 },
  { stage: "Pre-seed", date: "Aug 2024", amount: 4, lead: "Arbor Fund", others: 0 },
];

export const MONTHS = ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
export const CAPITAL_2026 = [3.1, 3.4, 3.2, 4.0, 4.6, 4.4, 5.3, 5.9, 5.6, 6.8, 7.9, 8.4];
export const CAPITAL_2025 = [2.4, 2.2, 2.6, 2.5, 2.9, 3.1, 3.0, 3.3, 3.6, 3.5, 3.9, 4.1];

export const HEAT_ROWS = ["Inference", "Compute", "Neurotech", "Robotics", "Bio", "Energy", "Defense", "Fintech"];
export const HEAT = HEAT_ROWS.map((_, r) => MONTHS.map((__, c) => Math.max(0, Math.round(6 + Math.sin(r * 1.7 + c * 0.6) * 5 + (r < 2 ? c * 0.9 : r === 2 ? c * 0.5 : 0)))));
