/** Money labels shared by server pages, client components, route handlers and share images (no JSX, no CSS). */
const fmt1 = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
/** $M in, "$20K" / "$4.5M" / "$1.2B" out; the unit is picked on the rounded value. */
export function money(m: number) {
  if (Number(m.toFixed(1)) >= 1000) return `$${fmt1(m / 1000)}B`;
  const k = Math.round(m * 1000);
  return m > 0 && k < 1000 ? `$${k}K` : `$${fmt1(m)}M`;
}
