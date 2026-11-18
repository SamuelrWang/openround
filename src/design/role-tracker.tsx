"use client";

/** A company's open roles: team mix, then search + function + location filters over a fixed-height paged list. */
import { ArrowUpRight, SearchX } from "lucide-react";
import { useMemo, useState } from "react";
import b from "./base.module.css";
import s from "./surfaces.module.css";
import { FilterField, PagedList, ToggleChips } from "./interactive";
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
 */
export function RoleItem({ title, team, location, remote, url, seen, company }: Pick<RoleRow, "title" | "team" | "location" | "remote" | "url" | "seen"> & { company?: { name: string; hue: Hue; logo?: string | null } }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className={cx(s.listRow, s.listRowTight)}>
      {company && <Logo name={company.name} hue={company.hue} src={company.logo} size="sm" />}
      <div className={b.grow}>
        <div className={b.stack}>
          <Text weight="medium" truncate>{title}</Text>
          <Text size="small" tone="muted" truncate>{[company?.name, team, location].filter(Boolean).join(" · ")}</Text>
        </div>
      </div>
      <div className={s.end}>
        {remote && <Pill tone="info">Remote</Pill>}
        <Text size="micro" tone="faint">{seen}</Text>
        <ArrowUpRight className={cx(b.iconSm, b.toneText2)} />
      </div>
    </a>
  );
}

const FIXED = 8;

function facet(rows: RoleRow[], key: (r: RoleRow) => string[]) {
  const m = new Map<string, number>();
  for (const r of rows) for (const k of key(r)) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}

export function RoleTracker({ roles, teams, pageSize = 6 }: { roles: RoleRow[]; teams: { label: string; value: number }[]; pageSize?: number }) {
  const [q, setQ] = useState("");
  const [cats, setCats] = useState<string[]>([]);
  const [places, setPlaces] = useState<string[]>([]);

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

  // Options come from all roles (so they never vanish mid-search); counts follow the other active filters.
  const allCats = facet(roles, (r) => [r.category]);
  const allPlaces = facet(roles, (r) => r.locations);
  const catCounts = facet(searched.filter(inPlace), (r) => [r.category]);
  const placeCounts = facet(searched.filter(inCat), (r) => r.locations);
  const rank = (m: Map<string, number>) => [...m].sort((x, y) => (x[0] === "Other" ? 1 : y[0] === "Other" ? -1 : y[1] - x[1] || x[0].localeCompare(y[0]))).map(([k]) => k);
  const catOptions = rank(allCats).map((k) => ({ value: k, label: k, count: catCounts.get(k) ?? 0 }));
  const placeOptions = rank(allPlaces).map((k) => ({ value: k, label: k, count: placeCounts.get(k) ?? 0 }));
  const clear = () => {
    setQ("");
    setCats([]);
    setPlaces([]);
  };

  return (
    <div className={cx(b.stack, b.g5)}>
      {teams.length > 1 && <ShareBars data={teams.map((t, i) => ({ ...t, accent: i === 0 }))} />}
      <div className={cx(b.stack, b.g3)}>
        <FilterField value={q} onChange={setQ} placeholder={`Search ${roles.length.toLocaleString("en-US")} roles`} />
        {catOptions.length > 1 && <ToggleChips label="Function" selected={cats} onChange={setCats} options={catOptions} max={catOptions.length > FIXED ? FIXED - 1 : undefined} />}
        {placeOptions.length > 1 && <ToggleChips label="Location" selected={places} onChange={setPlaces} options={placeOptions} max={placeOptions.length > FIXED ? FIXED - 1 : undefined} />}
      </div>
      {shown.length ? (
        <PagedList
          key={`${q}|${cats.join()}|${places.join()}`}
          label="roles"
          pageSize={pageSize}
          rows={shown.map((r) => (
            <RoleItem key={r.url} {...r} />
          ))}
        />
      ) : (
        <EmptyState icon={SearchX} title="No roles match" action={<Button size="sm" onClick={clear}>Clear filters</Button>} />
      )}
    </div>
  );
}
