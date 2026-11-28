"use client";

/**
 * React access to saved items. `saved` is the one store the site uses: swap `localSaved` for an
 * account-backed store here when accounts exist.
 */
import { useSyncExternalStore } from "react";
import { localSaved } from "./local";
import type { SavedEntry, SavedKind } from "./types";

export const saved = localSaved;

const NONE: SavedEntry[] = [];
const subscribe = (fn: () => void) => saved.subscribe(fn);

/** Every saved entry, newest first. Empty on the server and on the first client render. */
export function useSavedList(): SavedEntry[] {
  return useSyncExternalStore(subscribe, () => saved.list(), () => NONE);
}

export function useIsSaved(kind: SavedKind, id: string): boolean {
  return useSyncExternalStore(
    subscribe,
    () => saved.list().some((e) => e.kind === kind && e.id === id),
    () => false,
  );
}
