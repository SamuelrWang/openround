/**
 * Conflicts (Samuel ruling 2026-11-18: "Just pick one"). When sources disagree on a scalar fact, pick one
 * deterministically by source priority (docs/RESEARCH.md): company's own page > lead investor or acquirer >
 * SEC / registry > top-tier press > other press > database > anything else. Tie → higher confidence. Still tied →
 * the value already in the file (or the first staged). Losers go to `review` as "alt:" lines with their URL.
 */
import { PRESS_OUTLETS } from "../../src/data/inclusion";
import { host, type Prov } from "./doc";

export type PickCtx = { website?: string; investorHosts: Set<string> };
const CONF = { high: 2, medium: 1, low: 0 } as const;

export function sourceRank(p: Pick<Prov, "source_url" | "source_kind" | "publisher">, ctx: PickCtx) {
  const h = host(p.source_url);
  if (p.source_kind === "company" || (ctx.website && h && h === host(ctx.website))) return 0;
  if (h && ctx.investorHosts.has(h)) return 1;
  if (p.source_kind === "registry" || /(^|\.)sec\.gov$/.test(h)) return 2;
  if (p.publisher && PRESS_OUTLETS.includes(p.publisher.toLowerCase())) return 3;
  if (p.source_kind === "press") return 4;
  if (p.source_kind === "database") return 5;
  return 6;
}

/** True when `a` strictly beats `b` (rank, then confidence). Equal → false, so the incumbent stays. */
export function beats(a: Pick<Prov, "source_url" | "source_kind" | "publisher" | "confidence">, b: Pick<Prov, "source_url" | "source_kind" | "publisher" | "confidence">, ctx: PickCtx) {
  const ra = sourceRank(a, ctx);
  const rb = sourceRank(b, ctx);
  if (ra !== rb) return ra < rb;
  return CONF[a.confidence] > CONF[b.confidence];
}

/** Best of several staged facts; stable (first wins ties). */
export function pickBest<T extends Pick<Prov, "source_url" | "source_kind" | "publisher" | "confidence">>(list: T[], ctx: PickCtx): T {
  return list.reduce((best, x) => (beats(x, best, ctx) ? x : best));
}

export const altLine = (field: string, value: unknown, url: string) => `alt: ${field} = ${typeof value === "string" ? value : JSON.stringify(value)} (${url})`;

/** A file's source entry as a Prov, for comparing an existing value. */
export function provOf(sources: Record<string, { url: string; kind?: string; publisher?: string; retrieved?: string }> | undefined, key: string | undefined, confidence: "high" | "medium" | "low" = "medium"): Prov | undefined {
  const s = key ? sources?.[key] : undefined;
  return s ? { source_url: s.url, source_kind: s.kind, publisher: s.publisher, retrieved: s.retrieved ?? "", confidence } : undefined;
}
