/** Tracker blocks: the composed pieces a startup-tracker page is made of. Built only from the parts above. */
import { ArrowUpRight, Pencil, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { isValidElement, type ReactNode } from "react";
import b from "./base.module.css";
import s from "./surfaces.module.css";
import { day } from "./dates";
import { money } from "./money";
import { PagedList, StarToggle } from "./interactive";
import { Barcode, Figure, LineChart, Meter, Sparkline } from "./ui-data";
import { Card, CardHead, List, ListRow, ValueCol } from "./ui-page";
import { AvatarStack, Button, cx, Delta, Grow, Identity, Logo, Pill, PillLink, StageBadge, Text, type Hue, type PillTone, type Stage } from "./ui";

export interface Company {
  id: string;
  name: string;
  hue: Hue;
  sector: string;
  city: string;
  stage: Stage;
  raised: number; // $M total
  lastRound: { amount: number; date: string };
  valuation?: number; // $M
  headcount: number;
  growth: number; // 90d headcount %
  trend: number[];
  investors: { name: string; hue?: Hue }[];
  watched?: boolean;
}

export { money } from "./money";

/** Identity, stage, the number that matters (total raised), trend, who backs it. Whole card opens the profile. */
export function CompanyCard({ c }: { c: Company }) {
  return (
    <Card size="sm">
      <div className={b.between}>
        <Identity name={c.name} hue={c.hue} sub={`${c.sector} · ${c.city}`} href={`#${c.id}`} />
        <StarToggle name={c.name} initial={c.watched} />
      </div>
      <div className={cx(b.between, b.alignEnd)}>
        <Figure value={money(c.raised)} label="Total raised" size="lead" />
        <div className={cx(b.stack, b.g1)}>
          <Sparkline values={c.trend} width={84} height={26} />
          <div className={cx(b.row, b.g1)}>
            <Delta value={c.growth} />
            <Text size="micro" tone="muted">90d</Text>
          </div>
        </div>
      </div>
      <div className={b.between}>
        <StageBadge stage={c.stage} />
        <AvatarStack people={c.investors} max={3} />
      </div>
    </Card>
  );
}

/** A sector at a glance: name, capital, change, deal rhythm. Opens the sector. */
export function SectorTile({ name, companies, capital, delta, deals, href }: { name: string; companies: number; capital: string; delta: number; deals: number[]; href: string }) {
  return (
    <Card size="sm" href={href}>
      <div className={b.between}>
        <div className={b.stack}>
          <Text weight="medium">{name}</Text>
          <Text size="micro" tone="muted">{companies} companies</Text>
        </div>
        <ArrowUpRight className={cx(b.icon, b.toneText2)} />
      </div>
      <Figure value={capital} label="Raised, 12 mo" size="lead" end={<Delta value={delta} pill />} />
      <Barcode values={deals} size="sm" />
    </Card>
  );
}

export function LeaderRow({ rank, c, value, sub }: { rank: number; c: Pick<Company, "id" | "name" | "hue" | "sector" | "stage" | "trend">; value: string; sub: ReactNode }) {
  return (
    <ListRow rank={rank} href={`#${c.id}`} end={<><Sparkline values={c.trend} /><ValueCol value={value} sub={sub} /></>}>
      <Identity name={c.name} hue={c.hue} sub={c.sector} size="sm" />
    </ListRow>
  );
}

/** The reference's calendar list: one date tile, its events as small cards. */
export function DateGroup({ day, month, items }: { day: number; month: string; items: { time: string; title: string; sub: string; href: string }[] }) {
  return (
    <div className={s.dateGroup}>
      <div className={s.dateTile}>
        <span className={s.dateDay}>{day}</span>
        <span className={s.dateMonth}>{month}</span>
      </div>
      <div className={s.dateItems}>
        {items.map((it) => (
          <Link key={it.title} href={it.href} className={s.dateItem}>
            <div className={b.stack}>
              <Text size="small" weight="medium">{it.time}</Text>
              <Text size="small" tone="muted" truncate>{`${it.title} · ${it.sub}`}</Text>
            </div>
            <ArrowUpRight className={cx(b.iconSm, s.dateArrow)} />
          </Link>
        ))}
      </div>
    </div>
  );
}

export interface Round {
  stage: Stage | "Announced";
  date: string;
  amount: number;
  lead: string;
  others: number;
}

/** Funding rounds, earliest first. The latest dot is coral; a rumoured round is hollow. */
export function RoundTimeline({ rounds }: { rounds: Round[] }) {
  return (
    <div className={s.timeline}>
      {rounds.map((r, i) => (
        <div key={r.date + r.stage} className={s.tlItem}>
          <div className={s.tlRail}>
            <span className={cx(s.tlDot, i === rounds.length - 1 && s.tlDotLatest, r.stage === "Announced" && s.tlDotEmpty)} />
            {i < rounds.length - 1 && <span className={s.tlLine} />}
          </div>
          <div className={s.tlBody}>
            <div className={cx(b.row, b.g2)}>
              {r.stage === "Announced" ? <Text size="small" weight="medium">Rumoured</Text> : <StageBadge stage={r.stage} />}
              <Text size="small" tone="muted">{r.date}</Text>
            </div>
            <Text size="small" tone="text2">{r.others ? `Led by ${r.lead} · +${r.others} more` : `Led by ${r.lead}`}</Text>
          </div>
          <span className={s.tlAmount}>{money(r.amount)}</span>
        </div>
      ))}
    </div>
  );
}

/** One activity event: who, what happened, when. */
export function FeedItem({ icon: Icon, company, hue, children, meta, time }: { icon: LucideIcon; company: string; hue: Hue; children: ReactNode; meta?: ReactNode; time: string }) {
  return (
    <div className={s.feedItem}>
      <Logo name={company} hue={hue} />
      <div className={s.feedBody}>
        <Text size="small">{children}</Text>
        <div className={cx(b.row, b.g2)}>
          <span className={cx(b.row, b.g0, b.micro, b.toneMuted)}>
            <Icon className={b.iconSm} />
            {time}
          </span>
          {meta}
        </div>
      </div>
    </div>
  );
}

/** Side-by-side metrics; the best value in each row gets the coral dot. */
export function Compare({ companies, metrics }: { companies: Pick<Company, "name" | "hue" | "stage" | "sector">[]; metrics: { label: string; values: string[]; best?: number }[] }) {
  const cols = `minmax(calc(120 * var(--u)), auto) repeat(${companies.length}, minmax(calc(150 * var(--u)), calc(240 * var(--u))))`;
  return (
    <div className={s.compare} style={{ gridTemplateColumns: cols }}>
      <span />
      {companies.map((c) => (
        <div key={c.name} className={s.compareHead}>
          <Identity name={c.name} hue={c.hue} sub={c.sector} size="sm" />
          <StageBadge stage={c.stage} />
        </div>
      ))}
      {metrics.map((m) => (
        <div key={m.label} style={{ display: "contents" }}>
          <span className={s.compareLabel}>{m.label}</span>
          {m.values.map((v, i) => (
            <span key={i} className={cx(s.compareCell, m.best === i && s.compareBest)}>{v}</span>
          ))}
        </div>
      ))}
    </div>
  );
}

export { day, month } from "./dates";

/** A category at a glance: what it is, capital, stage mix, who leads it. Opens the category. */
/** On phones it shrinks to a two-up tile: name, money raised and the startup count; the rest waits on the category page. */
export function CategoryCard({ name, label, href, count, raised, mix, top }: { name: string; label: string; href: string; count: number; raised: number; mix: { early: number; growth: number; late: number }; top: { name: string; hue: Hue; logo?: string | null }[] }) {
  const startups = `${count.toLocaleString("en-US")} ${count === 1 ? "startup" : "startups"}`;
  return (
    <Card size="sm" href={href}>
      {/* The head takes the spare height, so a name that wraps doesn't push its figure out of line with the row's */}
      <Grow>
        <div className={b.between}>
          <div className={b.stack}>
            <Text size="lead" weight="medium">{name}</Text>
            <span className={b.hidePhone}>
              <Text size="small" tone="muted">{label}</Text>
            </span>
          </div>
          <span className={b.hidePhone}>
            <AvatarStack people={top} max={3} square />
          </span>
        </div>
      </Grow>
      <Figure
        value={money(raised)}
        label={
          <>
            <span className={b.hidePhone}>{`Raised across ${startups}`}</span>
            <span className={b.phoneOnly}>{startups}</span>
          </>
        }
        size="lead"
      />
      <div className={cx(b.stack, b.g2, b.hidePhone)}>
        <Meter parts={[{ label: "Early", value: mix.early, tone: "well" }, { label: "Growth", value: mix.growth, tone: "ink" }, { label: "Late", value: mix.late, tone: "accent" }]} />
        <Text size="micro" tone="muted">{`${mix.early} early · ${mix.growth} growth · ${mix.late} late`}</Text>
      </div>
    </Card>
  );
}

/* ---------- Dossier blocks ---------- */

export type InvestorKind = "vc" | "cvc" | "accelerator" | "incubator" | "studio" | "family-office" | "angel-syndicate" | "other" | "person";
const INVESTOR_TONE: Record<InvestorKind, PillTone> = { vc: "well", cvc: "outline", accelerator: "info", incubator: "info", studio: "info", "family-office": "outline", "angel-syndicate": "tint", other: "outline", person: "tint" };
export const INVESTOR_KIND_LABEL: Record<InvestorKind, string> = { vc: "Fund", cvc: "Corporate", accelerator: "Accelerator", incubator: "Incubator", studio: "Studio", "family-office": "Family office", "angel-syndicate": "Syndicate", other: "Other", person: "Angel" };

/** Pill per investor, toned by kind; links to the investor. */
export function InvestorPill({ name, href, kind }: { name: string; href: string; kind: InvestorKind }) {
  return (
    <PillLink href={href} tone={INVESTOR_TONE[kind]}>
      {name}
    </PillLink>
  );
}

/** One round in a list (the home page's latest rounds): who raised, the stage, how much and when. On phones the stage moves into the line under the amount, so the one-liner keeps its room. */
export function RoundRow({ name, hue, logo, href, sub, round, amount, date }: { name: string; hue: Hue; logo?: string | null; href: string; sub: string; round: string; amount: string | null; date: string }) {
  const stage = round !== "Other" ? round : null;
  return (
    <ListRow
      href={href}
      end={
        <>
          <span className={b.hidePhone}>
            <StageBadge stage={round} />
          </span>
          <ValueCol value={amount ?? "—"} sub={<Text size="micro" tone="muted">{stage && <span className={b.phoneOnly}>{`${stage} · `}</span>}{date}</Text>} />
        </>
      }
    >
      <Identity name={name} hue={hue} logo={logo} sub={sub} size="sm" />
    </ListRow>
  );
}

/**
 * One recent round: who raised, how much, at what stage, who led it. The startup's name opens its dossier and
 * each investor pill opens the investor, so the card itself is not a link. With no named lead, the first
 * participants show instead; `more` counts the rest.
 */
export function RoundTile({ name, hue, logo, href, sub, round, amount, date, investors, more = 0 }: { name: string; hue: Hue; logo?: string | null; href: string; sub: string; round: string; amount: string; date: string; investors: { name: string; href: string; kind: InvestorKind }[]; more?: number }) {
  return (
    <Card size="sm">
      <Identity name={name} hue={hue} logo={logo} sub={sub} size="sm" href={href} />
      <Figure value={amount} label={date} size="lead" end={<StageBadge stage={round} />} />
      {investors.length > 0 && (
        <div className={cx(b.row, b.g1, b.wrap)}>
          {investors.map((i) => (
            <InvestorPill key={i.href} name={i.name} href={i.href} kind={i.kind} />
          ))}
          {more > 0 && <Pill tone="outline">{`+${more}`}</Pill>}
        </div>
      )}
    </Card>
  );
}

/** What a page still lacks, and the one action that fixes it: the prefilled edit form. Nothing when complete. */
export function MissingInfo({ missing, href }: { missing: string[]; href: string }) {
  if (!missing.length) return null;
  return (
    <Card size="sm">
      <CardHead title="Needs info" sub={`${missing.length} missing`} />
      <div className={cx(b.row, b.g1, b.wrap)}>
        {missing.map((m) => (
          <Pill key={m} tone="outline">{m}</Pill>
        ))}
      </div>
      <div className={b.row}>
        <Button href={href} variant="primary" size="sm" icon={Pencil}>Add info</Button>
      </div>
    </Card>
  );
}

/** Key for investor pill tones. */
export function InvestorLegend() {
  return (
    <div className={cx(b.row, b.g2, b.wrap)}>
      {(["vc", "person", "accelerator", "cvc"] as const).map((k) => (
        <Pill key={k} tone={INVESTOR_TONE[k]} dot>
          {INVESTOR_KIND_LABEL[k]}
        </Pill>
      ))}
    </div>
  );
}

export interface TimelineRound {
  id: string;
  round: string;
  date: string;
  amount: string | null;
  valuation: string | null;
  participants: { name: string; href: string; kind: InvestorKind; lead: boolean }[];
  source: { label: string; href: string };
}

/** Investor pills on one round line before the rest fold behind "+N more": six on wide screens, three on phones. */
const PILLS_SHOWN = 6;
const PILLS_SHOWN_PHONE = 3;

/**
 * Pills past the first few fold behind a "+N more" pill that opens them in place (a details element: no script).
 * Phones fold after PILLS_SHOWN_PHONE: the pills between the two caps hide there until the fold opens. A fold of
 * one is not worth it, so a line just over a cap shows whole.
 */
function Folded({ children }: { children: ReactNode[] }) {
  const n = children.length;
  if (n <= PILLS_SHOWN_PHONE + 1) return <>{children}</>;
  const wide = n <= PILLS_SHOWN + 1 ? n : PILLS_SHOWN;
  return (
    <>
      {children.slice(0, PILLS_SHOWN_PHONE)}
      {children.slice(PILLS_SHOWN_PHONE, wide).map((c, i) => (
        <span key={isValidElement(c) && c.key != null ? c.key : i} className={s.foldPhone}>{c}</span>
      ))}
      <details className={cx(s.fold, wide === n && s.foldPhoneOnly)}>
        <summary className={cx(b.pillHit, s.foldMore)}>
          <span className={cx(b.pill, b.pillOutline)}>
            {wide < n && <span className={b.hidePhone}>{`+${n - wide} more`}</span>}
            <span className={b.phoneOnly}>{`+${n - PILLS_SHOWN_PHONE} more`}</span>
          </span>
        </summary>
        {wide < n && <div className={cx(b.row, b.g1, b.wrap)}>{children.slice(wide)}</div>}
      </details>
    </>
  );
}

/** Rounds in time order, earliest first (pass them that way): amount, valuation, who led, who joined, and the source. The latest round gets the coral dot. A long investor list shows its first few, then "+N more". */
export function FundingTimeline({ rounds }: { rounds: TimelineRound[] }) {
  return (
    <div className={s.timeline}>
      {rounds.map((r, i) => {
        const leads = r.participants.filter((p) => p.lead);
        const rest = r.participants.filter((p) => !p.lead);
        return (
          <div key={r.id} className={s.tlItem}>
            <div className={s.tlRail}>
              <span className={cx(s.tlDot, i === rounds.length - 1 && s.tlDotLatest)} />
              {i < rounds.length - 1 && <span className={s.tlLine} />}
            </div>
            <div className={s.tlBody}>
              <div className={cx(b.row, b.g2, b.wrap)}>
                <StageBadge stage={r.round} />
                <Text size="small" tone="muted">{r.date}</Text>
                {r.valuation && <Text size="small" tone="muted">{`· ${r.valuation}`}</Text>}
              </div>
              {leads.length > 0 && (
                <div className={cx(b.row, b.g1, b.wrap)}>
                  <Text size="small" tone="text2">Led by</Text>
                  <Folded>{leads.map((p) => <InvestorPill key={p.href} {...p} />)}</Folded>
                </div>
              )}
              {rest.length > 0 && (
                <div className={cx(b.row, b.g1, b.wrap)}>
                  <Text size="small" tone="text2">{leads.length ? "With" : "Investors"}</Text>
                  <Folded>{rest.map((p) => <InvestorPill key={p.href} {...p} />)}</Folded>
                </div>
              )}
              <a href={r.source.href} target="_blank" rel="noreferrer" className={cx(b.row, b.g0, b.micro, b.toneMuted, b.link, s.tlSource)}>
                {r.source.label}
                <ArrowUpRight className={b.iconSm} />
              </a>
            </div>
            <span className={s.tlAmount}>{r.amount ?? <Text tone="faint">Undisclosed</Text>}</span>
          </div>
        );
      })}
    </div>
  );
}


const ARTICLE_TYPE: Record<string, string> = { news: "News", press: "Press", podcast: "Podcast", feature: "Feature", video: "Video" };

/** Articles, newest first, in a fixed-height list paged in place. Media rows carry their type. */
export function ArticleList({ items, showType, pageSize = 6 }: { items: { headline: string; url: string; outlet: string; date: string; type?: string }[]; showType?: boolean; pageSize?: number }) {
  return (
    <PagedList
      label="articles"
      pageSize={pageSize}
      rows={items.map((a) => (
        <a key={a.url} href={a.url} target="_blank" rel="noreferrer" className={cx(s.listRow, s.listRowTight)}>
          <div className={b.grow}>
            <div className={cx(b.stack, b.g0)}>
              <Text weight="medium" truncate>{a.headline}</Text>
              <Text size="small" tone="muted" truncate>{[a.outlet, a.date].filter(Boolean).join(" · ")}</Text>
            </div>
          </div>
          <div className={s.end}>
            {showType && a.type && <Pill tone={a.type === "press" ? "well" : "outline"}>{ARTICLE_TYPE[a.type] ?? a.type[0].toUpperCase() + a.type.slice(1)}</Pill>}
            <ArrowUpRight className={cx(b.iconSm, b.toneText2)} />
          </div>
        </a>
      ))}
    />
  );
}

/**
 * A page's History card: when it last changed and the full history on GitHub, in one line. Community
 * contributions (`by`) are listed under it with the contributor's face, "@login" and a Contributor pill, each
 * opening their profile; maintainers' commits are not listed.
 */
export function ChangeLog({ changes, fullUrl }: { changes: { sha: string; date: string; author: string; subject: string; url: string; by?: string; avatar?: string }[]; fullUrl: string }) {
  if (!changes.length) return null;
  const latest = changes.reduce((a, c) => (c.date > a ? c.date : a), "");
  const credited = changes.filter((c) => c.by).slice(0, 5);
  return (
    <Card size="sm">
      <CardHead title="History" sub={`Updated ${day(latest)}`} end={<Button href={fullUrl} size="sm" variant="ghost" iconEnd={ArrowUpRight}>GitHub</Button>} />
      {credited.length > 0 && (
        <List>
          {credited.map((c) => (
            <Link key={c.sha + c.url} href={c.url} className={cx(s.listRow, s.listRowTight)}>
              <Logo name={c.by!} hue="well" size="sm" face src={c.avatar} />
              <div className={b.grow}>
                <div className={b.stack}>
                  <Text size="small" weight="medium" truncate>{c.subject}</Text>
                  <Text size="micro" tone="muted" truncate>{`${day(c.date)} · @${c.by}`}</Text>
                </div>
              </div>
              <Pill tone="tint">Contributor</Pill>
            </Link>
          ))}
        </List>
      )}
    </Card>
  );
}

/**
 * A source's title. One left blank or set to its own URL reads as the address without the scheme, keeping a short
 * path ("cbinsights.com/company/1balance") and dropping a long one (an article slug) for the host alone.
 */
const SOURCE_PATH_MAX = 24;
function sourceTitle(title: string, url: string) {
  if (title.trim() && !/^https?:\/\//i.test(title.trim())) return title;
  try {
    const u = new URL(url);
    const host = u.host.replace(/^www\./i, "");
    const path = u.pathname.replace(/\/+$/, "");
    return path.length <= SOURCE_PATH_MAX ? `${host}${path}` : host;
  } catch {
    return title || url;
  }
}

/** Where the facts on a page came from. Titles that are bare URLs read as host and path. */
export function SourceList({ items }: { items: { title: string; url: string; meta: string }[] }) {
  return (
    <List>
      {items.map((x) => (
        <a key={x.url} href={x.url} target="_blank" rel="noreferrer" className={cx(s.listRow, s.listRowTight)}>
          <div className={b.grow}>
            <div className={b.stack}>
              <Text size="small" weight="medium" truncate>{sourceTitle(x.title, x.url)}</Text>
              <Text size="micro" tone="muted" truncate>{x.meta}</Text>
            </div>
          </div>
          <ArrowUpRight className={cx(b.iconSm, b.toneText2)} />
        </a>
      ))}
    </List>
  );
}

/** Headcount readings: a line once there are two, the single reading otherwise. */
export function HeadcountView({ points }: { points: { label: string; count: number; source: string }[] }) {
  if (points.length >= 2) {
    const last = points[points.length - 1];
    return (
      <div className={cx(b.stack, b.g4)}>
        <Figure value={last.count.toLocaleString("en-US")} label={`${last.label} · ${last.source}`} size="lead" />
        <LineChart series={[{ name: "Headcount", values: points.map((p) => p.count), tone: "ink", area: true }]} xLabels={[points[0].label, last.label]} yFormat={(n) => Math.round(n).toLocaleString("en-US")} />
      </div>
    );
  }
  const p = points[0];
  return <Figure value={p.count.toLocaleString("en-US")} label={`${p.label} · ${p.source}`} size="lead" />;
}

/**
 * People or organisations as rows: mark, name, a short line, a value on the right. No `href`: links nowhere. `control`: e.g. an unsave toggle.
 * `limit` + `more`: only the first `limit` rows are rendered (and sent), then "Show all N" links to `more`, a URL
 * where the page renders this list without a limit.
 */
export function EntityList({ items, empty, limit, more }: { items: { name: string; href?: string; hue: Hue; sub?: string; end?: ReactNode; face?: boolean; logo?: string | null; control?: ReactNode; key?: string }[]; empty?: string; limit?: number; more?: string }) {
  if (!items.length) return empty ? <Text size="small" tone="muted">{empty}</Text> : null;
  const cut = limit !== undefined && more !== undefined && items.length > limit;
  const list = (
    <List>
      {(cut ? items.slice(0, limit) : items).map((i) => (
        <ListRow key={i.key ?? (i.href ?? i.name) + (i.sub ?? "")} tight href={i.href} end={i.end} control={i.control}>
          <Identity name={i.name} hue={i.hue} sub={i.sub} face={i.face} logo={i.logo} size="sm" />
        </ListRow>
      ))}
    </List>
  );
  if (!cut) return list;
  return (
    <div className={cx(b.stack, b.g3)}>
      {list}
      <div className={b.row}>
        <Button href={more} size="sm" variant="ghost" stay>{`Show all ${items.length.toLocaleString("en-US")}`}</Button>
      </div>
    </div>
  );
}

/** Roles over time: title, organisation, years, and an outcome when there is one. */
export function ExperienceList({ items }: { items: { title: string; org: string; years: string; outcome?: string; href?: string }[] }) {
  return (
    <List>
      {items.map((x) => {
        const body = (
          <>
            <div className={b.grow}>
              <div className={b.stack}>
                <Text weight="medium">{x.org}</Text>
                <Text size="small" tone="muted">{x.title}</Text>
              </div>
            </div>
            <div className={s.end}>
              {x.outcome && <Pill tone="outline">{x.outcome}</Pill>}
              {x.years && <Text size="small" tone="muted">{x.years}</Text>}
            </div>
          </>
        );
        return x.href ? (
          <Link key={x.org + x.title} href={x.href} className={cx(s.listRow, s.listRowTight)}>
            {body}
          </Link>
        ) : (
          <div key={x.org + x.title} className={cx(s.listRow, s.listRowTight)}>
            {body}
          </div>
        );
      })}
    </List>
  );
}
