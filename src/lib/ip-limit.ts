/** The client's IP: the first x-forwarded-for hop (set by the host), else x-real-ip; "local" in dev. */
export const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";

/**
 * A fixed-window limit per IP: the returned check answers the seconds to wait (0 = allowed). In memory, so per
 * server instance: a soft guard against floods, not a quota.
 */
export function ipLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { start: number; count: number }>();
  return (ip: string) => {
    const now = Date.now();
    if (hits.size > 10_000) for (const [k, v] of hits) if (now - v.start > windowMs) hits.delete(k);
    const e = hits.get(ip);
    if (!e || now - e.start > windowMs) {
      hits.set(ip, { start: now, count: 1 });
      return 0;
    }
    e.count++;
    return e.count > limit ? Math.ceil((e.start + windowMs - now) / 1000) : 0;
  };
}
