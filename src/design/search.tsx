"use client";

/**
 * Site search. Loads a prebuilt JSON index on first focus, matches every query word against each
 * entry, ranks title hits first, groups by type and caps results. ↑↓ move, Enter opens, Esc closes;
 * "/" or ⌘K focuses the primary box (the hero on the home page, else the nav).
 */
import { CornerDownLeft, Folder, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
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

let indexPromise: Promise<SearchEntry[]> | null = null;
function loadIndex(url: string) {
  indexPromise ??= fetch(url)
    .then((r) => (r.ok ? r.json() : []))
    .then(decodeIndex)
    .catch(() => {
      indexPromise = null;
      return [];
    });
  return indexPromise;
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

export function SearchBox({ size = "md", placeholder = "Search", primary, indexUrl = "/search-index.json", entries: given }: { size?: "md" | "lg"; placeholder?: string; primary?: boolean; indexUrl?: string; entries?: SearchEntry[] }) {
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<SearchEntry[] | null>(given ?? null);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const ensure = useCallback(() => {
    if (!entries) loadIndex(indexUrl).then(setEntries);
  }, [entries, indexUrl]);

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
    } else if (e.key === "Enter" && flat[active]) {
      e.preventDefault();
      go(flat[active]);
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
          placeholder={placeholder}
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
            <div className={s.state}>Loading index…</div>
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
                          <ResultMark name={h.title} hue={h.hue} face={h.type === "person"} src={h.logo} />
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

/** The result's logo, lazy-loaded at a fixed size; the monogram when there is none or it fails to load. */
function ResultMark({ name, hue, face, src }: { name: string; hue?: Hue; face?: boolean; src?: string }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed)
    return (
      <span className={s.mark24} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element -- small static files from public/logos */}
        <img src={src} alt="" width={24} height={24} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      </span>
    );
  return <Logo name={name} hue={hue ?? "well"} size="sm" face={face} />;
}
