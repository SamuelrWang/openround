"use client";

/** SaveButton: save / unsave one startup, investor or role into the store in src/saved. Renders nothing while PROFILE_LIVE is off. */
import { PROFILE_LIVE } from "@/config";
import { saved, useIsSaved } from "@/saved/client";
import type { SavedKind, SavedSnap } from "@/saved/types";
import { SaveToggle } from "./interactive";

export function SaveButton({ kind, id, snap, size = "md" }: { kind: SavedKind; id: string; snap: SavedSnap; size?: "sm" | "md" }) {
  const on = useIsSaved(kind, id);
  if (!PROFILE_LIVE) return null;
  return <SaveToggle name={snap.name} size={size} saved={on} onChange={(next) => (next ? saved.save({ kind, id, snap }) : saved.remove(kind, id))} />;
}

