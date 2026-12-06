import type { Deal, Startup } from "@/data";
import { exitLabel } from "@/data/status";
import { month } from "@/design/dates";
import { money } from "@/design/money";
import type { FootStat } from "@/design/ui-page";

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

/** Text as a sentence for a description: one-liners are stored without a closing period. */
export const sentence = (text: string) => (text.trim() ? (/[.!?…]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`) : "");

/** A round's name for display: "Other" is the data's catch-all, so it shows no name. */
export const roundName = (round: string) => (round === "Other" ? "" : round);

/** "1 round", "3 rounds": the label for a count. */
export const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);
export { kindLabel } from "@/data";

/**
 * The one number a dossier leads with (its ink panel and its share image), with the label taken from the same
 * fact: the newest priced round's valuation, else the stated valuation, else total raised, else the last round.
 * Then up to three foot stats that never repeat it; an exit takes the place of open roles. Null when nothing
 * about its funding is known.
 */
export function dossierNumbers(s: Startup): { figure: { value: string; label: string }; foot: FootStat[] } | null {
  const priced = s.rounds.find((r) => r.valuation !== null);
  const last = s.rounds[0];
  const lead: "valuation" | "raised" | "round" | null = priced || s.valuation !== null ? "valuation" : s.raised !== null ? "raised" : last ? "round" : null;
  if (!lead) return null;
  const figure =
    lead === "valuation"
      ? priced
        ? { value: money(priced.valuation!), label: `${priced.basis === "pre" ? "Pre-money valuation" : "Valuation"} · ${[roundName(priced.round), month(priced.date)].filter(Boolean).join(", ")}` }
        : { value: money(s.valuation!), label: "Valuation" }
      : lead === "raised"
        ? { value: money(s.raised!), label: "Raised" }
        : roundName(last.round)
          ? { value: last.round, label: `Last round · ${month(last.date)}` }
          : { value: month(last.date), label: "Last round" };
  const exit = exitLabel(s);
  const n = s.rounds.length;
  const foot: (FootStat | false)[] = [
    lead !== "raised" && s.raised !== null && { value: money(s.raised), label: "Raised" },
    n > 0 && { value: String(n), label: plural(n, "Round") },
    exit ? { value: s.exit?.date ? month(s.exit.date) : "—", label: exit } : s.roles.length > 0 && { value: s.roles.length.toLocaleString("en-US"), label: plural(s.roles.length, "Open role") },
    lead !== "round" && !!last && last.amount !== null && (n > 1 || lead !== "raised") && { value: money(last.amount), label: roundName(last.round) || "Last round" },
    s.investors.length > 0 && { value: String(s.investors.length), label: plural(s.investors.length, "Investor") },
    !!s.founded && { value: s.founded.slice(0, 4), label: "Founded" },
  ];
  const stats = foot.filter((f): f is FootStat => !!f);
  // An exit always shows, even when three stats come before it.
  const ex = exit ? stats.find((f) => f.label === exit) : undefined;
  const top = stats.filter((f) => f !== ex).slice(0, ex ? 2 : 3);
  return { figure, foot: ex ? [...top.slice(0, 2), ex] : top };
}
