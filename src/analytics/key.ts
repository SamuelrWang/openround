import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** The private /stats page's key (env STATS_KEY), compared in constant time. No key set: the page is off. */
export function statsKeyOk(given: string | null | undefined) {
  const key = process.env.STATS_KEY ?? "";
  if (!key || !given) return false;
  // Hashing first gives equal lengths, so timingSafeEqual never throws and the length is not leaked.
  return timingSafeEqual(digest(given), digest(key));
}
