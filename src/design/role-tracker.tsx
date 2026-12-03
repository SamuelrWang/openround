"use client";

/** A company's open roles: team mix, then search + function + location filters over a fixed-height paged list. */
import { ArrowUpRight, SearchX } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import b from "./base.module.css";
import s from "./surfaces.module.css";
import { FilterField, MultiSelect, PagedList, Toolbar } from "./interactive";
import { RowsState, useFullRows } from "./list-state";
import { SaveButton } from "./saved";
import { ShareBars } from "./ui-data";
import { Button, cx, EmptyState, Logo, Pill, Text, type Hue } from "./ui";

export interface RoleRow {
  title: string;
  team: string;
  location: string;
  remote: boolean;
  url: string;
  seen: string;
  /** Job function from the role index (src/data/role-category.ts). */
  category: string;
  /** Normalized places: "Remote", cities, or a country. */
  locations: string[];
}

/**
 * One role as a row: title, team and place, Remote pill, when it was seen; opens the posting.
 * `company` leads the row with the company mark and name (lists that mix companies, like saved roles).
 * `save` puts a control at the row's end (the link still covers the rest of the row). `closed`: the posting
 * is gone, so the row reads Closed and links nowhere.
 */
export function RoleItem({ title, team, location, remote, url, seen, company, save, closed }: Pick<RoleRow, "title" | "team" | "location" | "remote" | "url" | "seen"> & { company?: { name: string; hue: Hue; logo?: string | null }; save?: ReactNode; closed?: boolean }) {
  const body = (
    <div className={b.stack}>
      <Text weight="medium" tone={closed ? "muted" : undefined} truncate>{title}</Text>
      <Text size="small" tone="muted" truncate>{[company?.name, team, location].filter(Boolean).join(" · ")}</Text>
    </div>
  );
  const end = (
    <>
      {closed ? <Pill tone="outline">Closed</Pill> : remote && <Pill tone="info">Remote</Pill>}
      {seen && <Text size="micro" tone="faint">{seen}</Text>}
      {!closed && <ArrowUpRight className={cx(b.iconSm, b.toneText2)} />}
    </>
  );
  const mark = company && <Logo name={company.name} hue={company.hue} src={company.logo} size="sm" />;
  if (!save && !closed)
    return (
      <a href={url} target="_blank" rel="noreferrer" className={cx(s.listRow, s.listRowTight)}>
        {mark}
        <div className={b.grow}>{body}</div>
        <div className={s.end}>{end}</div>
      </a>
    );
  return (
    <div className={cx(s.listRow, s.listRowTight, !closed && s.listRowLinked)}>
      {mark}
      <div className={b.grow}>
        {closed ? body : (
          <a href={url} target="_blank" rel="noreferrer" className={s.rowLink}>
            {body}
          </a>
        )}
      </div>
      <div className={s.end}>
        {end}
        {save && <span className={s.rowControl}>{save}</span>}
      </div>
    </div>
  );
}

function facet(rows: RoleRow[], key: (r: RoleRow) => string[]) {
  const m = new Map<string, number>();
  for (const r of rows) for (const k of key(r)) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}

/** Function and location counts over every role (src/data/rows.ts `roleFacets`). */
export type RoleFacets = { category: [string, number][]; location: [string, number][] };

/**
 * `company`: the startup these roles belong to; each row then gets a save toggle (saved roles keep its name).
 * `src`: `roles` holds only the first ones (of `total`, with `facets` counted over all); a search, filter or later
 * page loads every role from `src` once. Without `src`, `roles` is the whole list.
 */
export function RoleTracker({ roles: first, teams, pageSize = 6, company, src, total, facets }: { roles: RoleRow[]; teams: { label: string; value: number }[]; pageSize?: number; company?: string; src?: string; total?: number; facets?: RoleFacets }) {
  const [q, setQ] = useState("");
  const [cats, setCats] = useState<string[]>([]);
  const [places, setPlaces] = useState<string[]>([]);
  const [later, setLater] = useState(false);
  const filtering = !!q.trim() || cats.length > 0 || places.length > 0;
  const full = useFullRows<RoleRow>(src ?? "", !!src && (filtering || later));
  const roles = src ? full.rows ?? first : first;
  const all = src && !full.rows ? total ?? first.length : roles.length;

  const searched = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return roles;
    return roles.filter((r) => {
      const hay = `${r.title} ${r.team} ${r.location} ${r.category} ${r.locations.join(" ")}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [roles, q]);

  const inCat = (r: RoleRow) => !cats.length || cats.includes(r.category);
  const inPlace = (r: RoleRow) => !places.length || r.locations.some((l) => places.includes(l));
  const shown = searched.filter((r) => inCat(r) && inPlace(r));
  const partial = !!src && !full.rows;

  // Options come from all roles (so they never vanish mid-search); counts follow the other active filters.
  const allCats = partial && facets ? new Map(facets.category) : facet(roles, (r) => [r.category]);
  const allPlaces = partial && facets ? new Map(facets.location) : facet(roles, (r) => r.locations);
  const catCounts = partial ? allCats : facet(searched.filter(inPlace), (r) => [r.category]);
  const placeCounts = partial ? allPlaces : facet(searched.filter(inCat), (r) => r.locations);
  const rank = (m: Map<string, number>) => [...m].sort((x, y) => (x[0] === "Other" ? 1 : y[0] === "Other" ? -1 : y[1] - x[1] || x[0].localeCompare(y[0]))).map(([k]) => k);
  const catOptions = rank(allCats).map((k) => ({ value: k, label: k, count: catCounts.get(k) ?? 0 }));
  const placeOptions = rank(allPlaces).map((k) => ({ value: k, label: k, count: placeCounts.get(k) ?? 0 }));
  const clear = () => {
    setQ("");
    setCats([]);
    setPlaces([]);
  };

  return (
    <div className={cx(b.stack, b.g5)} onPointerEnter={src ? full.prefetch : undefined} onFocus={src ? full.prefetch : undefined}>
      {teams.length > 1 && <ShareBars data={teams.map((t, i) => ({ ...t, accent: i === 0 }))} />}
      <Toolbar>
        <FilterField value={q} onChange={setQ} placeholder={`Search ${all.toLocaleString("en-US")} roles`} />
        {catOptions.length > 1 && <MultiSelect label="Function" selected={cats} onChange={setCats} options={catOptions} />}
        {placeOptions.length > 1 && <MultiSelect label="Location" selected={places} onChange={setPlaces} options={placeOptions} />}
      </Toolbar>
      {partial && filtering ? (
        <RowsState failed={full.failed} retry={full.retry} noun="roles" />
      ) : shown.length ? (
        <PagedList
          key={`${q}|${cats.join()}|${places.join()}`}
          label="roles"
          pageSize={pageSize}
          total={partial ? all : shown.length}
          onPage={(p) => p * pageSize > first.length && setLater(true)}
          rows={shown.map((r) => (
            <RoleItem key={r.url} {...r} save={company ? <SaveButton kind="role" id={r.url} size="sm" snap={{ name: r.title, startup: company, team: r.team, location: r.location, remote: r.remote }} /> : undefined} />
          ))}
        />
      ) : (
        <EmptyState icon={SearchX} title="No roles match" action={<Button size="sm" onClick={clear}>Clear filters</Button>} />
      )}
    </div>
  );
}
