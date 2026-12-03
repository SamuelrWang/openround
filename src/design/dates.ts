/** Date labels shared by server pages, client components and route handlers (no JSX, no CSS). */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-10" or "2026-10-14" → "Oct 2026"; "2022" stays "2022". */
export const month = (iso: string) => (iso.length >= 7 ? `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : iso);
/** "2026-10-14" → "Oct 14, 2026"; coarser dates fall back to month(). */
export const day = (iso: string) => (iso.length === 10 ? `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}, ${iso.slice(0, 4)}` : month(iso));
