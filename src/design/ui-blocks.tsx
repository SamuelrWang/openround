/** Tracker blocks: the composed pieces a startup-tracker page is made of. Built only from the parts above. */
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import b from "./base.module.css";
import s from "./surfaces.module.css";
import { StarToggle } from "./interactive";
import { Barcode, Figure, Meter, Sparkline } from "./ui-data";
import { Card, ListRow, ValueCol } from "./ui-page";
import { AvatarStack, cx, Delta, Identity, Logo, StageBadge, Text, type Hue, type Stage } from "./ui";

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

export const money = (m: number) => (m >= 1000 ? `$${(m / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 })}B` : `$${m.toLocaleString("en-US", { maximumFractionDigits: 1 })}M`);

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

/** Funding rounds, newest first. The newest dot is coral; a rumoured round is hollow. */
export function RoundTimeline({ rounds }: { rounds: Round[] }) {
  return (
    <div className={s.timeline}>
      {rounds.map((r, i) => (
        <div key={r.date + r.stage} className={s.tlItem}>
          <div className={s.tlRail}>
            <span className={cx(s.tlDot, i === 0 && s.tlDotLatest, r.stage === "Announced" && s.tlDotEmpty)} />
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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-10" → "Oct 2026" */
export const month = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

/** A category at a glance: what it is, capital, stage mix, who leads it. Opens the category. */
export function CategoryCard({ name, label, href, count, raised, mix, top }: { name: string; label: string; href: string; count: number; raised: number; mix: { early: number; growth: number; late: number }; top: { name: string; hue: Hue }[] }) {
  return (
    <Card size="sm" href={href}>
      <div className={b.between}>
        <div className={b.stack}>
          <Text size="lead" weight="medium">{name}</Text>
          <Text size="small" tone="muted">{label}</Text>
        </div>
        <AvatarStack people={top} max={3} square />
      </div>
      <Figure value={money(raised)} label={`Raised across ${count} startups`} size="lead" />
      <div className={cx(b.stack, b.g2)}>
        <Meter parts={[{ label: "Early", value: mix.early, tone: "well" }, { label: "Growth", value: mix.growth, tone: "ink" }, { label: "Late", value: mix.late, tone: "accent" }]} />
        <Text size="micro" tone="muted">{`${mix.early} early · ${mix.growth} growth · ${mix.late} late`}</Text>
      </div>
    </Card>
  );
}
