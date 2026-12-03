/**
 * Row ordering shared by client tables and server pages, so a list sorted on the server (one page shipped) and
 * one sorted in the browser (every row shipped) come out in the same order. No JSX: safe in route handlers.
 */
import type { Hue } from "./ui";

export type Sort = { key: string; dir: "asc" | "desc" } | null;
export type SortKey<R> = (row: R) => number | string;

/** Rows ordered by a key: numbers subtract, anything else compares as text. */
export function orderRows<R>(rows: R[], by: SortKey<R> | undefined, dir: "asc" | "desc") {
  if (!by) return rows;
  return [...rows].sort((a, c) => {
    const x = by(a);
    const y = by(c);
    const n = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return dir === "asc" ? n : -n;
  });
}

/** "date.desc" → { key: "date", dir: "desc" } when the key is one of `keys`; else `fallback`. */
export function parseSort(raw: string | string[] | undefined, keys: readonly string[], fallback: Sort = null): Sort {
  const [key, dir] = (typeof raw === "string" ? raw : "").split(".");
  return keys.includes(key) && (dir === "asc" || dir === "desc") ? { key, dir } : fallback;
}

/** An investor's or angel's deal, one row per round (PortfolioTable). */
export interface DealRow {
  id: string;
  name: string;
  hue: Hue;
  logo?: string | null;
  href: string;
  category: string;
  round: string;
  /** Display date and a sortable key. */
  date: string;
  dateKey: string;
  amount: number | null;
  lead: boolean;
}

/** PortfolioTable's sortable columns. */
export const DEAL_SORT: Record<string, SortKey<DealRow>> = {
  name: (r) => r.name,
  round: (r) => r.round,
  lead: (r) => Number(r.lead),
  date: (r) => r.dateKey,
  amount: (r) => r.amount ?? -1,
};
