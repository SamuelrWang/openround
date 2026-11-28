"use client";

/**
 * SavedLists: the profile's saved companies, investors and roles, read from the store in src/saved and
 * resolved against current data by /api/saved (renamed slugs follow, closed roles read Closed). Renders
 * nothing while PROFILE_LIVE is off.
 */
import { Briefcase, Building2, Landmark, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { PROFILE_LIVE } from "@/config";
import { saved, useSavedList } from "@/saved/client";
import { LOOKUP_PATH, type ResolvedSaved, type SavedEntry, type SavedKind } from "@/saved/types";
import { SaveToggle } from "./interactive";
import { RoleItem } from "./role-tracker";
import { day, EntityList, month } from "./ui-blocks";
import { Card, CardHead, List } from "./ui-page";
import { EmptyState, Grid, Skeleton, StageBadge, Text, type Hue, type Stage } from "./ui";

const keyOf = (e: { kind: SavedKind; id: string }) => `${e.kind}\u0000${e.id}`;

/** Resolve saved entries against current data; renamed startups move to their new slug in the store. "failed": the lookup did not answer. */
function useResolved(entries: SavedEntry[]) {
  const ids = useMemo(() => entries.map((e) => `${keyOf(e)}\u0000${e.kind === "role" ? (e.snap.startup ?? "") : ""}`).sort().join("\n"), [entries]);
  const [found, setFound] = useState<{ ids: string; map: Map<string, ResolvedSaved> | "failed" } | null>(null);
  useEffect(() => {
    if (!ids) return;
    let live = true;
    const items = ids.split("\n").map((k) => {
      const [kind, id, startup] = k.split("\u0000");
      return { kind, id, ...(startup ? { startup } : {}) };
    });
    fetch(LOOKUP_PATH, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ items }) })
      .then((r) => (r.ok ? (r.json() as Promise<{ items: ResolvedSaved[] }>) : Promise.reject(new Error(String(r.status)))))
      .then(({ items: out }) => {
        if (!live) return;
        for (const r of out) if (r.kind === "startup" && r.state === "live" && r.slug !== r.id) saved.rename("startup", r.id, r.slug);
        setFound({ ids, map: new Map(out.map((r) => [keyOf(r), r])) });
      })
      .catch(() => live && setFound({ ids, map: "failed" }));
    return () => {
      live = false;
    };
  }, [ids]);
  return !ids ? new Map<string, ResolvedSaved>() : found?.ids === ids ? found.map : null;
}

const LISTS: { kind: SavedKind; title: string; icon: LucideIcon; none: string }[] = [
  { kind: "startup", title: "Companies", icon: Building2, none: "No companies saved" },
  { kind: "investor", title: "Investors", icon: Landmark, none: "No investors saved" },
  { kind: "role", title: "Roles", icon: Briefcase, none: "No roles saved" },
];

/** The viewer's saved companies, investors and roles, newest first, each with unsave. */
export function SavedLists() {
  const entries = useSavedList();
  const resolved = useResolved(entries);
  if (!PROFILE_LIVE) return null;
  return (
    <Grid min="lg">
      {LISTS.map((l) => {
        const mine = entries.filter((e) => e.kind === l.kind);
        return (
          <Card key={l.kind}>
            <CardHead title={l.title} sub={`${mine.length} saved`} />
            {!mine.length ? (
              <EmptyState icon={l.icon} title={l.none} />
            ) : !resolved ? (
              <List>
                {mine.map((e) => (
                  <Skeleton key={e.id} />
                ))}
              </List>
            ) : l.kind === "role" ? (
              <RoleRows entries={mine} resolved={resolved} />
            ) : (
              <EntityRows entries={mine} resolved={resolved} />
            )}
          </Card>
        );
      })}
    </Grid>
  );
}

function Unsave({ e }: { e: SavedEntry }) {
  return <SaveToggle name={e.snap.name} size="sm" saved onChange={() => saved.remove(e.kind, e.id)} />;
}

type Resolved = Map<string, ResolvedSaved> | "failed";
const STALE = "Couldn't refresh";

function EntityRows({ entries, resolved }: { entries: SavedEntry[]; resolved: Resolved }) {
  return (
    <EntityList
      items={entries.map((e) => {
        const when = <Text size="micro" tone="faint">{day(e.savedAt.slice(0, 10))}</Text>;
        if (resolved === "failed") return { key: e.id, name: e.snap.name, href: e.kind === "startup" ? `/s/${e.id}` : `/investors/${e.id}`, hue: "well" as Hue, sub: STALE, end: when, control: <Unsave e={e} /> };
        const r = resolved.get(keyOf(e));
        if (!r || r.state === "gone" || r.kind === "role") return { key: e.id, name: e.snap.name, hue: "well" as Hue, sub: "No longer listed", end: when, control: <Unsave e={e} /> };
        return {
          key: e.id,
          name: r.name,
          href: r.kind === "startup" ? `/s/${r.slug}` : `/investors/${r.slug}`,
          hue: r.hue as Hue,
          logo: r.logo,
          face: r.kind === "investor" && r.face,
          sub: r.sub,
          end: (
            <>
              {r.kind === "startup" && r.stage && <StageBadge stage={r.stage as Stage} />}
              {when}
            </>
          ),
          control: <Unsave e={e} />,
        };
      })}
    />
  );
}

function RoleRows({ entries, resolved }: { entries: SavedEntry[]; resolved: Resolved }) {
  return (
    <List>
      {entries.map((e) => {
        if (resolved === "failed") return <RoleItem key={e.id} title={e.snap.name} team={e.snap.team ?? ""} location={e.snap.location ?? ""} remote={!!e.snap.remote} url={e.id} seen={STALE} company={e.snap.startup ? { name: e.snap.startup, hue: "well" } : undefined} save={<Unsave e={e} />} />;
        const r = resolved.get(keyOf(e));
        if (r?.kind === "role" && r.state !== "gone")
          return <RoleItem key={e.id} title={r.title} team={r.team} location={r.location} remote={r.remote} url={r.url} seen={month(r.firstSeen)} closed={r.state === "closed"} company={r.startup ? { name: r.startup.name, hue: r.startup.hue as Hue, logo: r.startup.logo } : e.snap.startup ? { name: e.snap.startup, hue: "well" } : undefined} save={<Unsave e={e} />} />;
        // Not in the data any more: the snapshot taken at save time.
        return <RoleItem key={e.id} title={e.snap.name} team={e.snap.team ?? ""} location={e.snap.location ?? ""} remote={!!e.snap.remote} url={e.id} seen="" closed company={e.snap.startup ? { name: e.snap.startup, hue: "well" } : undefined} save={<Unsave e={e} />} />;
      })}
    </List>
  );
}
