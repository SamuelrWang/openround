"use client";

/** URL-synced list state and the pager footer shared by CategoryExplorer, InvestorExplorer and PeopleExplorer. */
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Pagination, Segmented, type Sort } from "./interactive";
import b from "./base.module.css";
import d from "./data.module.css";
import { cx } from "./ui";

export const SIZES = ["10", "25", "50"] as const;
export type Size = (typeof SIZES)[number];
const DEFAULT_SIZE: Size = "25";

/** Search, sort, page size and page, kept in the URL (without a navigation) alongside the caller's own filters. */
export function useListState(extra: Record<string, string>) {
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [sort, setSort] = useState<Sort>(() => {
    const [key, dir] = (sp.get("sort") ?? "").split(".");
    return key && (dir === "asc" || dir === "desc") ? { key, dir } : null;
  });
  const [size, setSize] = useState<Size>(() => ((SIZES as readonly string[]).includes(sp.get("size") ?? "") ? (sp.get("size") as Size) : DEFAULT_SIZE));
  const [page, setPage] = useState(() => Math.max(1, Number(sp.get("page")) || 1));
  const extraKey = JSON.stringify(extra);
  useEffect(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    for (const [k, v] of Object.entries(JSON.parse(extraKey) as Record<string, string>)) if (v) p.set(k, v);
    if (sort) p.set("sort", `${sort.key}.${sort.dir}`);
    if (size !== DEFAULT_SIZE) p.set("size", size);
    if (page > 1) p.set("page", String(page));
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [q, extraKey, sort, size, page]);
  return { sp, q, setQ, sort, setSort, size, setSize, page, setPage };
}

/** "1–25 of 340", rows per page and pagination. */
export function Pager({ total, per, page, pages, size, onSize, onPage }: { total: number; per: number; page: number; pages: number; size: Size; onSize: (v: Size) => void; onPage: (n: number) => void }) {
  return (
    <div className={d.tablePager}>
      <span className={cx(b.small, b.toneMuted)}>{total ? `${((page - 1) * per + 1).toLocaleString("en-US")}–${Math.min(page * per, total).toLocaleString("en-US")} of ${total.toLocaleString("en-US")}` : "0 of 0"}</span>
      <div className={cx(b.row, b.g3, b.wrap)}>
        <Segmented label="Rows per page" options={SIZES} value={size} onChange={onSize} />
        {pages > 1 && <Pagination key={`${pages}-${per}`} pages={pages} page={page} onChange={onPage} />}
      </div>
    </div>
  );
}
