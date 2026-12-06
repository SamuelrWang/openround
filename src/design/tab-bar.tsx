"use client";

import { CircleUser, House, Landmark, Search, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import b from "./base.module.css";
import { cx } from "./ui";

const ICON = { home: House, investors: Landmark, people: Users, profile: CircleUser };
export type TabIcon = keyof typeof ICON;
export interface Tab {
  label: string;
  href: string;
  icon: TabIcon;
  /** Other paths that belong to this tab (e.g. category pages to Home), each with the pages under it. */
  match?: string[];
}

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

/**
 * Phones only (under 720px): the reference kit's floating bar, the sections either side of a black search pill.
 * The pill focuses the page's search field (the hero's on the home page, else the nav's), which opens the keyboard
 * and its results; a section is marked on its own page and the pages under it.
 */
export function TabBar({ tabs, searchLabel = "Search" }: { tabs: Tab[]; searchLabel?: string }) {
  const path = usePathname();
  const mid = Math.ceil(tabs.length / 2);
  const item = (t: Tab) => {
    const Icon = ICON[t.icon];
    const on = (t.href === "/" ? path === "/" : under(path, t.href)) || !!t.match?.some((m) => under(path, m));
    return (
      <Link key={t.href} href={t.href} className={cx(b.tab, on && b.tabOn)} aria-current={on ? "page" : undefined}>
        <span className={b.tabIcon}>
          <Icon aria-hidden />
        </span>
        {t.label}
      </Link>
    );
  };
  const search = () => {
    const field = document.querySelector<HTMLInputElement>("input[data-search-primary]") ?? document.querySelector<HTMLInputElement>("input[data-search]");
    field?.focus();
  };
  return (
    <nav className={b.tabBar} aria-label="Sections">
      {tabs.slice(0, mid).map(item)}
      <button type="button" className={b.tabSearch} onClick={search} aria-label={searchLabel}>
        <Search aria-hidden />
      </button>
      {tabs.slice(mid).map(item)}
    </nav>
  );
}
