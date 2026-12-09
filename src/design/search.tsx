"use client";

/**
 * Site search. Loads a prebuilt JSON index on first focus, matches every query word against each
 * entry, ranks title hits first, groups by type and caps results. ↑↓ move, Enter opens, Esc closes;
 * "/" or ⌘K focuses the primary box (the hero on the home page, else the nav).
 */
import { CornerDownLeft, Folder, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { cx, Logo, type Hue } from "./ui";
import { decodeIndex } from "./search-index";
import s from "./search.module.css";

export interface SearchEntry {
  type: "startup" | "category" | "investor" | "person";
  title: string;
  sub: string;
  href: string;
  terms?: string;
  hue?: Hue;
  logo?: string;
}

const GROUPS: { type: SearchEntry["type"]; label: string }[] = [
  { type: "startup", label: "Startups" },
  { type: "investor", label: "Investors" },
  { type: "person", label: "People" },
  { type: "category", label: "Categories" },
];
const PER_GROUP = 5;
const MAX = 16;

const indexes = new Map<string, Promise<SearchEntry[]>>();
function loadIndex(url: string) {
  let p = indexes.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(decodeIndex)
      .catch((e: unknown) => {
        indexes.delete(url);
        throw e;
      });
    indexes.set(url, p);
  }
  return p;
}

export function rank(entries: SearchEntry[], query: string): { type: SearchEntry["type"]; label: string; hits: SearchEntry[] }[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  const scored: { e: SearchEntry; score: number }[] = [];
  for (const e of entries) {
    const terms = e.terms ?? `${e.title} ${e.sub}`.toLowerCase();
    if (!words.every((w) => terms.includes(w))) continue;
    const title = e.title.toLowerCase();
    const score = title === q ? 4 : title.startsWith(q) ? 3 : title.split(/\s+/).some((w) => w.startsWith(words[0])) ? 2 : 1;
    scored.push({ e, score });
  }
  scored.sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title));
  let left = MAX;
  return GROUPS.map((g) => {
    const hits = scored.filter((x) => x.e.type === g.type).slice(0, Math.min(PER_GROUP, left)).map((x) => x.e);
    left -= hits.length;
    return { ...g, hits };
  }).filter((g) => g.hits.length);
}

function highlight(text: string, query: string): ReactNode {
  const q = query.trim().split(/\s+/)[0];
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark className={s.mark}>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

/** Whether the page is at phone width (the design system's 720px line). False on the server and in the first render. */
const PHONE = "(max-width: 720px)";
function usePhone() {
  return useSyncExternalStore(
    (notify) => {
      const mq = window.matchMedia(PHONE);
      mq.addEventListener("change", notify);
      return () => mq.removeEventListener("change", notify);
    },
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}

/**
 * `indexUrl`: startups, investors and categories, loaded on first focus. `phonePlaceholder`: a shorter hint where
 * the long one would be cut off (the accessible label keeps the long one). `peopleUrl`: people (the larger half),
 * loaded only once a query leaves room in the results, i.e. few startups and investors match it.
 */
export function SearchBox({ size = "md", placeholder = "Search", phonePlaceholder, primary, indexUrl = "/search-index.json", peopleUrl = "/search-people.json", entries: given }: { size?: "md" | "lg"; placeholder?: string; phonePlaceholder?: string; primary?: boolean; indexUrl?: string; peopleUrl?: string; entries?: SearchEntry[] }) {
  const router = useRouter();
  const phone = usePhone();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [core, setCore] = useState<SearchEntry[] | null>(given ?? null);
  const [people, setPeople] = useState<SearchEntry[] | null>(given ? [] : null);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState(false);

  const ensure = useCallback(() => {
    if (core) return;
    setFailed(false);
    loadIndex(indexUrl).then(setCore, () => setFailed(true));
  }, [core, indexUrl]);
  const entries = useMemo(() => (core && people?.length ? [...core, ...people] : core), [core, people]);

  useEffect(() => {
    const t = setTimeout(() => setQuery(q), 80);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.closest("input, textarea, [contenteditable]") !== null);
      const want = (e.key === "/" && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k");
      if (!want) return;
      const main = document.querySelector<HTMLInputElement>("input[data-search-primary]");
      if (main && main !== input.current) return;
      if (!main && document.querySelector("input[data-search]") !== input.current) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const groups = useMemo(() => (entries ? rank(entries, query) : []), [entries, query]);
  // Few startup and investor hits leave room for people: load their index (once; a failure just leaves them out).
  const room = !people && !!core && query.trim().length >= 2 && groups.filter((g) => g.type === "startup" || g.type === "investor").reduce((n, g) => n + g.hits.length, 0) < 2 * PER_GROUP;
  useEffect(() => {
    if (room) loadIndex(peopleUrl).then(setPeople, () => setPeople([]));
  }, [room, peopleUrl]);
  const flat = groups.flatMap((g) => g.hits);
  const go = (e: SearchEntry) => {
    setOpen(false);
    setQ("");
    input.current?.blur();
    router.push(e.href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(flat.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      const hits = q === query ? flat : entries ? rank(entries, q).flatMap((g) => g.hits) : [];
      const hit = hits[q === query ? active : 0];
      if (!hit) return;
      e.preventDefault();
      go(hit);
    } else if (e.key === "Escape") {
      setOpen(false);
      input.current?.blur();
    }
  };

  const showPanel = open && q.trim().length > 0;
  let n = -1;
  return (
    <div className={cx(s.wrap, size === "lg" && cx(s.wrapLg, s.lg))} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOpen(false)}>
      <label className={s.field}>
        <Search className={s.icon} />
        <input
          ref={input}
          type="search"
          className={s.input}
          placeholder={phone && phonePlaceholder ? phonePlaceholder : placeholder}
          aria-label={placeholder}
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={`${id}-list`}
          aria-activedescendant={showPanel && flat[active] ? `${id}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          data-search=""
          data-search-primary={primary ? "" : undefined}
          value={q}
          onFocus={() => {
            ensure();
            setOpen(true);
          }}
          onChange={(e) => {
            ensure();
            setQ(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        <span className={s.kbd} aria-hidden>{size === "lg" ? "/" : "⌘K"}</span>
      </label>
      {showPanel && (
        <div className={s.panel} id={`${id}-list`} role="listbox">
          {!entries ? (
            <div className={s.state}>{failed ? "Search unavailable" : "Searching…"}</div>
          ) : groups.length === 0 ? (
            <div className={s.state}>No matches for “{q.trim()}”</div>
          ) : (
            <>
              {groups.map((g) => (
                <div key={g.type} className={s.group} role="group" aria-label={g.label}>
                  <div className={s.groupLabel}>{g.label}</div>
                  {g.hits.map((h) => {
                    n++;
                    const i = n;
                    return (
                      <Link
                        key={h.href + h.title}
                        id={`${id}-${i}`}
                        role="option"
                        aria-selected={i === active}
                        href={h.href}
                        className={cx(s.hit, i === active && s.hitOn)}
                        onMouseEnter={() => setActive(i)}
                        onClick={() => setOpen(false)}
                      >
                        {h.type === "category" ? (
                          <span className={s.catIcon}>
                            <Folder className={s.iconXs} />
                          </span>
                        ) : (
                          <Logo name={h.title} hue={h.hue ?? "well"} size="sm" face={h.type === "person"} src={h.logo} />
                        )}
                        <span className={s.hitText}>
                          <span className={s.hitTitle}>{highlight(h.title, query)}</span>
                          <span className={s.hitSub}>{h.sub}</span>
                        </span>
                        <CornerDownLeft className={cx(s.icon, s.hitEnter)} />
                      </Link>
                    );
                  })}
                </div>
              ))}
              <div className={s.foot} aria-hidden>
                <span>↑↓ move</span>
                <span>↵ open</span>
                <span>esc close</span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
