import type { Deal } from "@/data";
import { money, month } from "@/design/ui-blocks";

/** "$40M post-money"; null without a valuation. */
export const valuationLabel = (v: number | null, basis: string) => (v === null ? null : `${money(v)} ${basis === "pre" ? "pre-money" : "post-money"}`);

/** "$1M – $5M", "$1M+", "Up to $5M"; "" when neither bound is known. */
export const checkRange = (lo: number | null, hi: number | null) =>
  lo !== null && hi !== null ? `${money(lo)} – ${money(hi)}` : lo !== null ? `${money(lo)}+` : hi !== null ? `Up to ${money(hi)}` : "";

/** A person's title at a startup, marking founders whose role does not already say so. */
export const roleWithFounder = (role: string, founder: boolean) => (founder && !/founder/i.test(role) ? `${role} · Founder` : role);

/** PortfolioTable rows for a list of deals. */
export const dealRows = (deals: Deal[]) =>
  deals.map((d) => ({ id: d.round.id, name: d.startup.name, hue: d.startup.hue, logo: d.startup.logo, href: `/s/${d.startup.slug}`, category: d.startup.category.name, round: d.round.round, date: month(d.round.date), dateKey: d.round.date, amount: d.round.amount, lead: d.lead }));
