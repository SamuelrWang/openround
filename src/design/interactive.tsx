"use client";

/** Stateful controls. Choices of eight or fewer are visible buttons, never a dropdown. */
import { ArrowDown, ArrowUp, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, Search, Star, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import b from "./base.module.css";
import d from "./data.module.css";
import { orderRows, type Sort } from "./order";
import { cx } from "./ui";

/** Switches one view at a time under a Segmented bar (e.g. Overview · Portfolio). Every panel is rendered by the
 *  server and sent; only the chosen one is shown. For short panels: long ones use TabLinks (ui-page), which sends
 *  only the open tab. */
export function Tabs({ tabs, label }: { tabs: { label: string; content: ReactNode }[]; label: string }) {
  const shown = tabs.filter((t) => t.content);
  const [on, setOn] = useState(shown[0]?.label ?? "");
  if (!shown.length) return null;
  const current = shown.find((t) => t.label === on) ?? shown[0];
  return (
    <div className={cx(b.stack, b.g4)}>
      {shown.length > 1 && <Segmented label={label} options={shown.map((t) => t.label)} value={current.label} onChange={setOn} size="md" />}
      {current.content}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, size = "sm", tone = "light", label }: { options: readonly T[]; value?: T; onChange?: (v: T) => void; size?: "sm" | "md"; tone?: "light" | "ink" | "accent" | "black"; label: string }) {
  const [own, setOwn] = useState<T>(value ?? options[0]);
  const current = value ?? own;
  return (
    <div className={b.segWrap}>
      <div role="radiogroup" aria-label={label} className={cx(b.seg, size === "md" && b.segMd, tone === "ink" && b.segInk, tone === "accent" && b.segAccent, tone === "black" && b.segBlack)}>
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={o === current}
            className={cx(b.segBtn, o === current && b.segOn)}
            onClick={() => {
              setOwn(o);
              onChange?.(o);
            }}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Sector chips. Multi-select; an empty selection means all. */
export function ChipGroup({ options, initial = [], label }: { options: { label: string; count?: number }[]; initial?: string[]; label: string }) {
  const [on, setOn] = useState<string[]>(initial);
  return (
    <div role="group" aria-label={label} className={cx(b.row, b.g1, b.wrap)}>
      <button type="button" aria-pressed={on.length === 0} className={cx(b.chip, on.length === 0 && b.chipOn)} onClick={() => setOn([])}>
        All
      </button>
      {options.map((o) => {
        const active = on.includes(o.label);
        return (
          <button key={o.label} type="button" aria-pressed={active} className={cx(b.chip, active && b.chipOn)} onClick={() => setOn(active ? on.filter((x) => x !== o.label) : [...on, o.label])}>
            {o.label}
            {o.count !== undefined && <span className={b.chipCount}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function StarToggle({ initial = false, name }: { initial?: boolean; name: string }) {
  const [on, setOn] = useState(initial);
  return (
    <button type="button" aria-pressed={on} aria-label={on ? `Unwatch ${name}` : `Watch ${name}`} className={cx(b.star, on && b.starOn)} onClick={() => setOn(!on)}>
      <Star className={b.iconSm} />
    </button>
  );
}

/**
 * Save / unsave. `md`: a pill reading Save or Saved (dossier and investor heads). `sm`: a bookmark circle for
 * rows. Controlled with `saved` + `onChange`; uncontrolled otherwise (playground).
 */
export function SaveToggle({ name, saved: controlled, onChange, size = "md", initial = false }: { name: string; saved?: boolean; onChange?: (next: boolean) => void; size?: "sm" | "md"; initial?: boolean }) {
  const [own, setOwn] = useState(initial);
  const on = controlled ?? own;
  const toggle = () => {
    setOwn(!on);
    onChange?.(!on);
  };
  const label = on ? `Unsave ${name}` : `Save ${name}`;
  if (size === "sm")
    return (
      <button type="button" aria-pressed={on} aria-label={label} title={on ? "Saved" : "Save"} className={cx(b.star, on && b.starOn)} onClick={toggle}>
        <Bookmark className={b.iconSm} />
      </button>
    );
  return (
    <button type="button" aria-pressed={on} aria-label={label} className={cx(b.btn, on && b.btnPrimary, on && b.saveOn)} onClick={toggle}>
      <Bookmark className={b.icon} />
      {on ? "Saved" : "Save"}
    </button>
  );
}

/** Page buttons. Uncontrolled by default; pass `page` and `onChange` to drive it from a table. */
export function Pagination({ pages, initial = 1, page: controlled, onChange }: { pages: number; initial?: number; page?: number; onChange?: (p: number) => void }) {
  const [own, setOwn] = useState(initial);
  const page = controlled ?? own;
  const setPage = (p: number) => {
    setOwn(p);
    onChange?.(p);
  };
  const shown = useMemo(() => {
    const set = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
    return [...set].sort((a, c) => a - c);
  }, [page, pages]);
  return (
    <nav aria-label="Pages" className={b.pager}>
      <button type="button" className={b.pageBtn} aria-label="Previous page" disabled={page === 1} onClick={() => setPage(Math.max(1, page - 1))}>
        <ChevronLeft className={b.iconSm} />
      </button>
      {shown.map((p, i) => (
        <span key={p} className={cx(b.row, b.g0)}>
          {i > 0 && p - shown[i - 1] > 1 && <span className={b.pageGap}>…</span>}
          <button type="button" aria-current={p === page ? "page" : undefined} className={cx(b.pageBtn, p === page && b.pageOn)} onClick={() => setPage(p)}>
            {p}
          </button>
        </span>
      ))}
      <button type="button" className={b.pageBtn} aria-label="Next page" disabled={page === pages} onClick={() => setPage(Math.min(pages, page + 1))}>
        <ChevronRight className={b.iconSm} />
      </button>
    </nav>
  );
}

/* Dense sortable table with a sticky header. Columns are defined in client code (they carry renderers). */
export interface Column<R> {
  key: string;
  label: string;
  numeric?: boolean;
  muted?: boolean;
  strong?: boolean;
  /** Long text: one line, cut with an ellipsis. */
  clip?: boolean;
  /**
   * Phones (under 720px) stack each row: the first cell, then any "line" cells on lines of their own, then the other
   * cells together on one line, numbers after their label. "hide" leaves the column out on phones.
   */
  phone?: "line" | "hide";
  sort?: (row: R) => number | string;
  render: (row: R) => ReactNode;
}

/** A cell with no fact to show ("—", "Undisclosed"): faint in the table; on phones the cell is left out of its row. */
export function CellBlank({ children = "—" }: { children?: ReactNode }) {
  return <span className={d.cellBlank}>{children}</span>;
}

export type { Sort };

/** Rows ordered by the sort column's key: numbers subtract, anything else compares as text. */
export function sortRows<R>(rows: R[], columns: Column<R>[], sort: Sort | undefined) {
  const col = columns.find((c) => c.key === sort?.key);
  if (!sort || !col?.sort) return rows;
  return orderRows(rows, col.sort, sort.dir);
}

/**
 * Uncontrolled: sorts and (with `pageSize`) pages its own rows. Controlled (`sort` + `onSort`, `manual`):
 * the caller has already filtered, sorted and sliced the rows, and `footer` carries its pager.
 */
export function DataTable<R extends { id: string }>({ columns, rows, initialSort, free, label, rowHref, pageSize, sort: controlledSort, onSort, manual, footer, empty }: { columns: Column<R>[]; rows: R[]; initialSort?: NonNullable<Sort>; free?: boolean; label: string; rowHref?: (row: R) => string; pageSize?: number; sort?: Sort; onSort?: (s: NonNullable<Sort>) => void; manual?: boolean; footer?: ReactNode; empty?: ReactNode }) {
  const router = useRouter();
  const [ownSort, setOwnSort] = useState(initialSort);
  const sort = controlledSort === undefined ? ownSort : controlledSort ?? undefined;
  const [page, setPage] = useState(1);
  const sorted = useMemo(() => (manual ? rows : sortRows(rows, columns, sort)), [rows, columns, sort, manual]);
  const visible = !manual && pageSize ? sorted.slice((page - 1) * pageSize, page * pageSize) : sorted;
  const openRow = (e: React.MouseEvent, href: string) => {
    if ((e.target as HTMLElement).closest("a,button")) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) window.open(href, "_blank", "noopener");
    else router.push(href);
  };

  // The roles are explicit because phones restyle the table as blocks, and WebKit drops a table's semantics once its
  // parts lose their table display.
  return (
    <div className={cx(d.tableWrap, !free && d.tableWrapCapped)}>
      <table className={d.table} aria-label={label} role="table">
        <thead role="rowgroup" className={cx(!columns.some((c) => c.sort) && d.theadPlain)}>
          <tr role="row" className={d.headRow}>
            {columns.map((c) => {
              const on = sort?.key === c.key;
              const Icon = on ? (sort?.dir === "asc" ? ArrowUp : ArrowDown) : ChevronsUpDown;
              const next = { key: c.key, dir: on && sort?.dir === "desc" ? ("asc" as const) : ("desc" as const) };
              return (
                <th key={c.key} scope="col" role="columnheader" className={cx(d.th, c.numeric && d.thNum, !c.sort && d.thPlain, c.phone === "hide" && d.phoneHide)} aria-sort={on ? (sort?.dir === "asc" ? "ascending" : "descending") : undefined}>
                  {c.sort ? (
                    <button
                      type="button"
                      className={cx(d.sortBtn, on && d.sortOn)}
                      onClick={() => {
                        if (onSort) onSort(next);
                        else setOwnSort(next);
                        setPage(1);
                      }}
                    >
                      {c.label}
                      <Icon className={b.iconSm} />
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {visible.map((r) => (
            <tr key={r.id} role="row" className={cx(d.tr, rowHref && d.trLink)} onClick={rowHref ? (e) => openRow(e, rowHref(r)) : undefined} onAuxClick={rowHref ? (e) => e.button === 1 && openRow(e, rowHref(r)) : undefined}>
              {columns.map((c) => (
                <td key={c.key} role="cell" data-label={c.numeric ? c.label : undefined} className={cx(d.td, c.numeric && d.tdNum, c.muted && d.tdMuted, c.strong && d.tdStrong, c.clip && d.tdClip, c.phone === "line" && d.tdPhoneLine, c.phone === "hide" && d.phoneHide)}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {visible.length === 0 && empty}
      {footer}
      {!manual && pageSize && rows.length > pageSize && (
        <div className={d.tablePager}>
          <span className={cx(b.small, b.toneMuted)}>{`${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, rows.length)} of ${rows.length.toLocaleString("en-US")}`}</span>
          <Pagination pages={Math.ceil(rows.length / pageSize)} page={page} onChange={setPage} />
        </div>
      )}
    </div>
  );
}

/**
 * Multi-select filter chips with counts. "All" clears. Controlled; options with no rows are hidden by the caller.
 * `max`: show the first `max` options (callers pass them ranked) plus any selected one, and a "+N" chip that reveals the rest.
 */
export function ToggleChips({ options, selected, onChange, label, max }: { options: { value: string; label: string; count?: number }[]; selected: string[]; onChange: (next: string[]) => void; label: string; max?: number }) {
  const [open, setOpen] = useState(false);
  const capped = !open && max !== undefined && options.length > max + 1;
  const shown = capped ? options.filter((o, i) => i < max || selected.includes(o.value)) : options;
  return (
    <div role="group" aria-label={label} className={cx(b.row, b.g1, b.wrap, b.strip)}>
      <span className={cx(b.small, b.toneMuted, b.chipLabel)}>{label}</span>
      <button type="button" aria-pressed={selected.length === 0} className={cx(b.chip, selected.length === 0 && b.chipOn)} onClick={() => onChange([])}>
        All
      </button>
      {shown.map((o) => {
        const on = selected.includes(o.value);
        return (
          <button key={o.value} type="button" aria-pressed={on} className={cx(b.chip, on && b.chipOn)} onClick={() => onChange(on ? selected.filter((x) => x !== o.value) : [...selected, o.value])}>
            {o.label}
            {o.count !== undefined && <span className={b.chipCount}>{o.count.toLocaleString("en-US")}</span>}
          </button>
        );
      })}
      {capped && (
        <button type="button" className={b.chip} aria-label={`Show ${options.length - shown.length} more ${label.toLowerCase()} options`} onClick={() => setOpen(true)}>
          {`+${options.length - shown.length}`}
        </button>
      )}
    </div>
  );
}

/** A compact, controlled search field for filtering a list in place. */
export function FilterField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className={cx(b.search, b.searchCompact)}>
      <Search className={b.iconSm} />
      <input className={b.searchInput} value={value} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange(e.target.value)} type="search" />
      {value && (
        <button type="button" className={b.clearBtn} aria-label="Clear" onClick={() => onChange("")}>
          <X className={b.iconSm} />
        </button>
      )}
    </label>
  );
}

/**
 * A fixed-height list paged in place: the same number of row slots on every page (short pages are padded),
 * so nothing below moves. The ‹ › pager sits bottom-right and hides when everything fits on one page.
 */
export function PagedList({ rows, pageSize, label, total = rows.length, onPage }: { rows: ReactNode[]; pageSize: number; label: string; /** Rows in all when `rows` holds only the first pages; later pages stay blank until the caller supplies them. */ total?: number; /** Called with each page turned to (e.g. to load the rest). */ onPage?: (page: number) => void }) {
  const [own, setOwn] = useState(1);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(own, pages);
  const setPage = (p: number) => {
    setOwn(p);
    onPage?.(p);
  };
  const shown = rows.slice((page - 1) * pageSize, page * pageSize);
  const pad = pages > 1 ? pageSize - shown.length : 0;
  return (
    <div className={b.paged} aria-label={label}>
      <div className={b.pagedRows}>
        {shown.map((r, i) => (
          <div key={i} className={b.pagedRow}>
            {r}
          </div>
        ))}
        {Array.from({ length: pad }, (_, i) => (
          <div key={`pad-${i}`} className={b.pagedRow} aria-hidden />
        ))}
      </div>
      {pages > 1 && (
        <div className={b.pagedPager}>
          <span className={cx(b.small, b.toneMuted)}>{`${page} / ${pages}`}</span>
          <button type="button" className={b.pageBtn} aria-label={`Previous ${label}`} disabled={page === 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft className={b.iconSm} />
          </button>
          <button type="button" className={b.pageBtn} aria-label={`Next ${label}`} disabled={page === pages} onClick={() => setPage(page + 1)}>
            <ChevronRight className={b.iconSm} />
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Multi-select dropdown: a chip that opens a panel of checkbox rows with counts. Controlled; empty selection means all.
 * The chip reads "Label" when nothing is picked, "Label · N" (dark) when N are. Closes on outside click or Escape.
 */
export function MultiSelect({ options, selected, onChange, label }: { options: { value: string; label: string; count?: number }[]; selected: string[]; onChange: (next: string[]) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const on = selected.length > 0;
  return (
    <div ref={ref} className={b.select}>
      <button type="button" aria-haspopup="true" aria-expanded={open} className={cx(b.chip, on && b.chipOn)} onClick={() => setOpen(!open)}>
        {label}
        {on && <span className={b.chipCount}>{selected.length}</span>}
        <ChevronDown className={b.selectChevron} />
      </button>
      {open && (
        <div role="group" aria-label={label} className={b.selectPanel}>
          {options.map((o) => {
            const checked = selected.includes(o.value);
            return (
              <button key={o.value} type="button" role="checkbox" aria-checked={checked} className={b.selectOption} onClick={() => onChange(checked ? selected.filter((x) => x !== o.value) : [...selected, o.value])}>
                <span className={cx(b.selectBox, checked && b.selectBoxOn)}>{checked && <Check className={b.iconSm} />}</span>
                <span className={b.selectOptionLabel}>{o.label}</span>
                {o.count !== undefined && <span className={b.selectOptionCount}>{o.count.toLocaleString("en-US")}</span>}
              </button>
            );
          })}
          {on && (
            <div className={b.selectFoot}>
              <button type="button" className={b.chip} onClick={() => onChange([])}>
                Clear
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** One line of list controls: a search field that takes the room, then dropdowns. */
export function Toolbar({ children }: { children: ReactNode }) {
  return <div className={b.toolbar}>{children}</div>;
}
