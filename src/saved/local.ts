/**
 * The browser store: one localStorage key, every read and write in try/catch (private mode, full quota or
 * storage turned off just mean nothing is remembered). Other tabs follow through the `storage` event.
 */
import type { SavedEntry, SavedKind, SavedStore } from "./types";

const KEY = "openround:saved:v1";
const KINDS = new Set<SavedKind>(["startup", "investor", "role"]);
const EMPTY: SavedEntry[] = [];

let cache: SavedEntry[] | null = null;
const listeners = new Set<() => void>();

function valid(x: unknown): x is SavedEntry {
  if (!x || typeof x !== "object") return false;
  const e = x as Partial<SavedEntry>;
  return KINDS.has(e.kind as SavedKind) && typeof e.id === "string" && !!e.id && typeof e.savedAt === "string" && !!e.snap && typeof e.snap.name === "string";
}

function read(): SavedEntry[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(valid) : EMPTY;
  } catch {
    return EMPTY;
  }
}

function write(next: SavedEntry[]) {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Not persisted; the in-memory list still serves this tab.
  }
  for (const fn of listeners) fn();
}

const same = (e: SavedEntry, kind: SavedKind, id: string) => e.kind === kind && e.id === id;

export const localSaved: SavedStore = {
  list() {
    if (typeof window === "undefined") return EMPTY;
    cache ??= read();
    return cache;
  },
  save(entry) {
    const rest = this.list().filter((e) => !same(e, entry.kind, entry.id));
    write([{ ...entry, savedAt: new Date().toISOString() }, ...rest]);
  },
  remove(kind, id) {
    const all = this.list();
    if (all.some((e) => same(e, kind, id))) write(all.filter((e) => !same(e, kind, id)));
  },
  rename(kind, from, to) {
    const all = this.list();
    const old = all.find((e) => same(e, kind, from));
    if (!old || from === to) return;
    const kept = all.filter((e) => !same(e, kind, from));
    if (kept.some((e) => same(e, kind, to))) return write(kept);
    write([...kept, { ...old, id: to }].sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
  },
  subscribe(onChange) {
    listeners.add(onChange);
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== KEY && ev.key !== null) return;
      cache = read();
      onChange();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(onChange);
      window.removeEventListener("storage", onStorage);
    };
  },
};
