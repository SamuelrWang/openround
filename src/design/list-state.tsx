"use client";

/**
 * URL-synced list state, the pager footer and lazy full rows, shared by CategoryExplorer, InvestorExplorer,
 * PeopleExplorer and RoleTracker.
 */
import { CloudOff, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Pagination, Segmented, type Sort } from "./interactive";
import b from "./base.module.css";
import d from "./data.module.css";
import { Button, cx, EmptyState } from "./ui";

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

const loaded = new Map<string, Promise<unknown[]>>();
function load<R>(src: string) {
  let p = loaded.get(src);
  if (!p) {
    p = fetch(src)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .catch((e: unknown) => {
        loaded.delete(src);
        throw e;
      });
    loaded.set(src, p);
  }
  return p as Promise<R[]>;
}

/**
 * A list's rows when the page ships only the first ones. The page embeds `first` (enough for the default view);
 * once `need` turns true (a search, filter, sort or later page), every row loads from `src` once per visit.
 * `prefetch()` starts that load early, e.g. on pointer enter. `rows` is the full list once loaded, else null.
 */
export function useFullRows<R>(src: string, need: boolean) {
  const [rows, setRows] = useState<R[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [want, setWant] = useState(false);
  const go = need || want;
  useEffect(() => {
    if (!go || rows || failed) return;
    let live = true;
    load<R>(src).then(
      (r) => live && setRows(r),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [go, rows, failed, src]);
  return { rows, loading: go && !rows && !failed, failed, retry: () => setFailed(false), prefetch: () => setWant(true) };
}

/** A table's body while its rows load, or after the load failed (with a retry). */
export function RowsState({ failed, retry, noun }: { failed: boolean; retry: () => void; noun: string }) {
  return failed ? <EmptyState icon={CloudOff} title={`Couldn't load ${noun}`} action={<Button size="sm" onClick={retry}>Retry</Button>} /> : <EmptyState icon={LoaderCircle} title={`Loading ${noun}`} />;
}
