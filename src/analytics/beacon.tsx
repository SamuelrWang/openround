"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * First-party analytics, browser side (Samuel 2026-12-20): a page view on load and on every App Router navigation,
 * then the visible time on that page when it is hidden, left or closed. No cookies: the visit id lives in
 * sessionStorage (this tab only). Off when the browser sends Do Not Track or Global Privacy Control, and in dev
 * unless NEXT_PUBLIC_ANALYTICS_DEV=1. Posts to src/app/api/a/route.ts.
 */

const ENDPOINT = "/api/a";
/** Never counted: the private stats page. Query strings are never sent (search terms, the stats key). */
const SKIP = new Set(["/stats"]);

type View = { path: string; visible: number; since: number | null };
let view: View | null = null;
/** The first view of this page load carries the referrer; later ones are moves within the site. */
let landed = false;

function enabled() {
  if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_ANALYTICS_DEV !== "1") return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  const w = window as Window & { doNotTrack?: string };
  return !(nav.globalPrivacyControl === true || nav.doNotTrack === "1" || w.doNotTrack === "1");
}

function sessionId() {
  try {
    let id = sessionStorage.getItem("or-visit");
    if (!id) sessionStorage.setItem("or-visit", (id = crypto.randomUUID()));
    return id;
  } catch {
    return null; // storage blocked: this visit is not counted
  }
}

function send(event: Record<string, unknown>) {
  const sid = sessionId();
  if (!sid) return;
  const body = JSON.stringify({ ...event, sid });
  if (navigator.sendBeacon?.(ENDPOINT, body)) return;
  fetch(ENDPOINT, { method: "POST", body, keepalive: true }).catch(() => {}); // best effort: a lost beacon is one uncounted view
}

const device = () => (innerWidth < 720 ? "phone" : innerWidth < 1024 ? "tablet" : "desktop");

/** The external site that linked here, host only; none for links within the site. */
function referrerHost() {
  try {
    const host = document.referrer ? new URL(document.referrer).host : "";
    return host && host !== location.host ? host : undefined;
  } catch {
    return undefined;
  }
}

function start(path: string) {
  const first = !landed;
  landed = true;
  view = { path, visible: 0, since: document.visibilityState === "visible" ? Date.now() : null };
  const q = new URLSearchParams(location.search);
  const utm = (k: string) => q.get(`utm_${k}`)?.slice(0, 100) || undefined;
  send({ t: "pageview", p: path, d: device(), r: first ? referrerHost() : undefined, us: utm("source"), um: utm("medium"), uc: utm("campaign") });
}

/** Sends the visible time since the last send for the current view. */
function flush() {
  if (!view) return;
  if (view.since !== null) view.visible += Date.now() - view.since;
  view.since = null;
  if (view.visible >= 1) send({ t: "leave", p: view.path, ms: view.visible });
  view.visible = 0;
}

export function Beacon() {
  const pathname = usePathname();

  useEffect(() => {
    if (!enabled()) return;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
      else if (view) view.since = Date.now();
    };
    document.addEventListener("visibilitychange", onVisibility);
    addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      removeEventListener("pagehide", flush);
    };
  }, []);

  useEffect(() => {
    // Same path again (a re-render, React's dev double effect, a query change): the same view.
    if (!enabled() || view?.path === pathname) return;
    flush();
    view = null;
    if (!SKIP.has(pathname)) start(pathname);
  }, [pathname]);

  return null;
}
