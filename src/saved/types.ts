/**
 * What a viewer can save, shared by the browser store, the lookup route and the profile. Keys are stable ids:
 * startup id (its slug), investor slug, role posting URL. Each entry keeps a small snapshot taken when it was
 * saved, so a startup that leaves the data or a role that disappears still shows by name.
 */
export type SavedKind = "startup" | "investor" | "role";

export interface SavedSnap {
  name: string;
  /** Role only: the startup it belongs to and the posting's line. */
  startup?: string;
  team?: string;
  location?: string;
  remote?: boolean;
}

export interface SavedEntry {
  kind: SavedKind;
  id: string;
  /** ISO timestamp. */
  savedAt: string;
  snap: SavedSnap;
}

/**
 * The one storage interface. Today `localSaved` (this browser); later an account-backed store implements the
 * same shape and nothing else changes.
 */
export interface SavedStore {
  list(): SavedEntry[];
  save(entry: Omit<SavedEntry, "savedAt">): void;
  remove(kind: SavedKind, id: string): void;
  /** Move an entry to a new id (a renamed startup slug), keeping when it was saved. */
  rename(kind: SavedKind, from: string, to: string): void;
  subscribe(onChange: () => void): () => void;
}

/** What /api/saved answers for one entry: the current data, or why it is gone. */
export type ResolvedSaved =
  | { kind: "startup"; id: string; state: "live"; slug: string; name: string; hue: string; logo: string | null; sub: string; stage: string }
  | { kind: "investor"; id: string; state: "live"; slug: string; name: string; hue: string; logo: string | null; sub: string; face: boolean }
  | { kind: "role"; id: string; state: "live" | "closed"; title: string; team: string; location: string; remote: boolean; url: string; firstSeen: string; startup: { slug: string; name: string; hue: string; logo: string | null } | null }
  | { kind: SavedKind; id: string; state: "gone" };

export const LOOKUP_PATH = "/api/saved";
/** Saved entries per lookup; the route ignores the rest. */
export const LOOKUP_MAX = 500;
