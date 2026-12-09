/** Page parts and surfaces: nav, cards, wells, the ink panel, lists. Compose these; never restyle them. */
import { ArrowUpRight, Link2 } from "lucide-react";
import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import b from "./base.module.css";
import d from "./data.module.css";
import s from "./surfaces.module.css";
import { Button, cx, Skeleton, Text } from "./ui";

export function TopNav({ brand, links, search, end }: { brand: string; links: { label: string; href: string; on?: boolean }[]; search?: ReactNode; end?: ReactNode }) {
  return (
    <header className={b.nav}>
      <Link href="/" className={b.brand}>
        <span className={b.brandMark} aria-hidden />
        {brand}
      </Link>
      <nav className={b.navLinks} aria-label="Primary">
        {links.map((l) => (
          <Link key={l.label} href={l.href} className={cx(b.navLink, l.on && b.navLinkOn)} aria-current={l.on ? "page" : undefined}>
            {l.label}
          </Link>
        ))}
      </nav>
      <div className={b.navEnd}>
        {search}
        {end}
      </div>
    </header>
  );
}

export interface FooterLink {
  label: string;
  href: string;
  /** Leaves the site (GitHub, a licence): opens in a new tab with an arrow. */
  external?: boolean;
}

/** The site footer: brand and the main links, then one quiet line (licence, data date) with the legal links. */
export function Footer({ brand, links, legal, note }: { brand: string; links: FooterLink[]; legal: FooterLink[]; note?: ReactNode }) {
  return (
    <footer className={b.footer}>
      <div className={b.footerInner}>
        <div className={b.footerRow}>
          <Link href="/" className={b.footerBrand}>
            <span className={b.footerMark} aria-hidden />
            {brand}
          </Link>
          <FooterLinks label="Footer" links={links} />
        </div>
        <div className={cx(b.footerRow, b.footerFine)}>
          {note && <span>{note}</span>}
          <FooterLinks label="Legal" links={legal} />
        </div>
      </div>
    </footer>
  );
}
function FooterLinks({ label, links }: { label: string; links: FooterLink[] }) {
  return (
    <nav aria-label={label} className={b.footerLinks}>
      {links.map((l) =>
        l.external ? (
          <a key={l.label} href={l.href} target="_blank" rel="noreferrer" className={b.footerLink}>
            {l.label}
            <ArrowUpRight className={b.iconSm} />
          </a>
        ) : (
          <Link key={l.label} href={l.href} className={b.footerLink}>
            {l.label}
          </Link>
        ),
      )}
    </nav>
  );
}

/** A labelled band of a page: title, optional count, controls on the right. */
export function SectionHead({ title, count, end }: { title: string; count?: ReactNode; end?: ReactNode }) {
  return (
    <div className={b.between}>
      <div className={cx(b.row, b.g2, b.alignBaseline)}>
        <Text as="h2" size="h3">{title}</Text>
        {count !== undefined && <Text size="small" tone="muted">{count}</Text>}
      </div>
      {end && <div className={cx(b.row, b.g2, b.wrap)}>{end}</div>}
    </div>
  );
}

export function Card({ size = "md", flush, href, children }: { size?: "sm" | "md" | "lg"; flush?: boolean; href?: string; children: ReactNode }) {
  const className = cx(s.card, size === "sm" && s.cardSm, size === "lg" && s.cardLg, flush && s.cardFlush, href && s.cardLink);
  return href ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <section className={className}>{children}</section>
  );
}

/** Title, short subline, controls. `pad` when the card is flush (tables, lists). `as="h1"` when the card is the page (a consent screen). */
export function CardHead({ title, sub, end, pad, as = "span" }: { title: ReactNode; sub?: ReactNode; end?: ReactNode; pad?: boolean; as?: "span" | "h1" | "h2" }) {
  return (
    <div className={cx(s.head, pad && s.headPad)}>
      <div className={s.headText}>
        <Text as={as} size="lead" weight="medium">{title}</Text>
        {sub && <Text size="small" tone="muted">{sub}</Text>}
      </div>
      {end && <div className={cx(b.row, b.g2, s.headEnd)}>{end}</div>}
    </div>
  );
}

export function Well({ flush, children }: { flush?: boolean; children: ReactNode }) {
  return <div className={cx(s.well, flush && s.wellFlush)}>{children}</div>;
}

/** The signature panel: slate ink body, coral foot band of exactly three stats. */
export function InkPanel({ children, foot }: { children: ReactNode; foot?: [FootStat, FootStat, FootStat] }) {
  return (
    <section className={s.ink}>
      <div className={s.inkBody}>{children}</div>
      {foot && (
        <div className={s.inkFoot}>
          {foot.map((f) => (
            <div key={f.label} className={s.inkFootCell}>
              <span className={s.inkFootValue}>
                {f.value}
                {f.unit && <span className={s.inkFootUnit}>{f.unit}</span>}
              </span>
              <span className={s.inkFootLabel}>{f.label}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
export interface FootStat {
  value: string;
  unit?: string;
  label: string;
}
export function InkCenter({ children }: { children: ReactNode }) {
  return <div className={s.inkCenter}>{children}</div>;
}

/** A light card that sits on an ink band (the reference's card-over-strip). */
export function Banded({ children, band }: { children: ReactNode; band: ReactNode }) {
  return (
    <div className={b.stack}>
      <div className={s.banded}>
        <Card size="lg">{children}</Card>
      </div>
      <div className={s.band}>{band}</div>
    </div>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <div className={s.list}>{children}</div>;
}

/** One row of a list. `rank` draws the leaderboard number; top three in coral. */
export function ListRow({ rank, href, tight, children, end, control }: { rank?: number; href?: string; tight?: boolean; children: ReactNode; end?: ReactNode; control?: ReactNode }) {
  const className = cx(s.listRow, tight && s.listRowTight);
  const lead = rank !== undefined && <span className={cx(s.rank, rank <= 3 && s.rankTop)}>{rank}</span>;
  // A control (save) can't sit inside a link: the link covers the row from below and the control sits above it.
  if (control)
    return (
      <div className={cx(className, href && s.listRowLinked)}>
        {lead}
        <div className={b.grow}>
          {href ? (
            <Link href={href} className={s.rowLink}>
              {children}
            </Link>
          ) : (
            children
          )}
        </div>
        <div className={s.end}>
          {end}
          <span className={s.rowControl}>{control}</span>
        </div>
      </div>
    );
  const body = (
    <>
      {lead}
      <div className={b.grow}>{children}</div>
      {end && <div className={s.end}>{end}</div>}
    </>
  );
  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** Right-aligned value with a small line under it. */
export function ValueCol({ value, sub }: { value: ReactNode; sub?: ReactNode }) {
  return (
    <div className={s.valueCol}>
      <span className={s.value}>{value}</span>
      {sub}
    </div>
  );
}

export function Pop({ children }: { children: ReactNode }) {
  return <div className={s.pop}>{children}</div>;
}

/** A padded line inside a flush card: a table's toolbar, or (`line`) its footer. */
export function CardBar({ line, children }: { line?: boolean; children: ReactNode }) {
  return <div className={cx(s.cardBar, line && s.cardBarLine)}>{children}</div>;
}

/** Page title block: title, short subline, controls on the right. */
export function PageHead({ title, sub, end, lead }: { title: ReactNode; sub?: ReactNode; end?: ReactNode; lead?: ReactNode }) {
  return (
    <div className={s.pageHead}>
      {lead}
      <div className={s.pageHeadText}>
        <Text as="h1" size="h1">{title}</Text>
        {sub && <Text size="lead" tone="muted">{sub}</Text>}
      </div>
      {end && <div className={cx(b.row, b.g2, s.pageHeadEnd)}>{end}</div>}
    </div>
  );
}

export function Crumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className={b.crumbs}>
      {items.map((it, i) => (
        <span key={it.label} className={cx(b.row, b.g1)}>
          {i > 0 && <span className={b.crumbSep}>/</span>}
          {it.href ? <Link href={it.href}>{it.label}</Link> : <span aria-current="page">{it.label}</span>}
        </span>
      ))}
    </nav>
  );
}

/** Chips that navigate (categories). `on` marks the current one. */
export function ChipLinks({ items, label, onInk, strip }: { items: { label: string; href: string; on?: boolean; count?: number }[]; label: string; onInk?: boolean; /** One sideways-scrolling line on phones (navigation above a page's content). */ strip?: boolean }) {
  return (
    <nav aria-label={label} className={cx(b.row, b.g1, b.wrap, strip && b.strip)}>
      {items.map((it) => (
        <Link key={it.href} href={it.href} aria-current={it.on ? "page" : undefined} className={cx(b.chip, onInk && b.chipOnInk, it.on && b.chipOn)}>
          {it.label}
          {it.count !== undefined && <span className={b.chipCount}>{it.count.toLocaleString("en-US")}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** Label / value pairs on hairlines. `long` stacks the value under its label and lets it wrap. */
export function Facts({ items }: { items: { label: string; value: ReactNode; long?: boolean }[] }) {
  return (
    <dl className={s.facts}>
      {items.map((it) => (
        <div key={it.label} className={cx(s.fact, it.long && s.factLong)}>
          <dt>{it.label}</dt>
          <dd>{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Outbound links (website, socials, careers); blank hrefs are skipped. `tiles`: each link's mark above its label (dossier header); default: hugging chips with an arrow. */
export function ExternalLinks({ links, label, tiles }: { links: { label: string; href?: string; icon?: ComponentType<{ className?: string }> }[]; label: string; tiles?: boolean }) {
  const shown = links.filter((l): l is typeof l & { href: string } => !!l.href);
  if (!shown.length) return null;
  return (
    <nav aria-label={label} className={cx(b.row, tiles ? b.g2 : b.g1, b.wrap, tiles && b.tileStrip)}>
      {shown.map((l) => {
        const Mark = l.icon ?? Link2;
        return tiles ? (
          <a key={l.label + l.href} href={l.href} target="_blank" rel="noreferrer" className={b.linkTile}>
            <Mark className={b.linkTileMark} />
            {l.label}
          </a>
        ) : (
          <a key={l.label + l.href} href={l.href} target="_blank" rel="noreferrer" className={b.chip}>
            {l.label}
            <ArrowUpRight className={b.iconSm} />
          </a>
        );
      })}
    </nav>
  );
}

/** The top of a company's homepage (stored by collect:shots), linking to the site. No capture, no box. */
export function SiteShot({ src, href, host, captured }: { src?: string | null; href: string; host: string; captured?: string }) {
  if (!src) return null;
  return (
    <a href={href} target="_blank" rel="noreferrer" className={s.shot} aria-label={`Open ${host}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static capture from public/shots, already sized */}
      <img src={src} alt={`${host} homepage`} width={1600} height={800} decoding="async" />
      <span className={s.shotTag}>
        {host}
        {captured && <span className={s.shotDate}>{captured}</span>}
        <ArrowUpRight className={b.iconSm} />
      </span>
    </a>
  );
}

/** The home hero: an ink panel with display type, the main search, jump-in chips and a data motif. `foot` sits below it and overlaps its bottom edge (the connect card). */
export function Hero({ eyebrow, title, search, chips, art, foot }: { eyebrow: ReactNode; title: ReactNode; search: ReactNode; chips?: ReactNode; art?: ReactNode; foot?: ReactNode }) {
  const hero = (
    <section className={cx(s.hero, !!foot && s.heroHasFoot)}>
      <div className={s.heroBody}>
        <div className={s.heroEyebrow}>{eyebrow}</div>
        <h1 className={s.heroTitle}>{title}</h1>
        <div className={s.heroSearch}>{search}</div>
        {chips && <div className={s.heroChips}>{chips}</div>}
      </div>
      {art && <div className={s.heroArt} aria-hidden>{art}</div>}
    </section>
  );
  if (!foot) return hero;
  return (
    <div className={s.heroWrap}>
      {hero}
      <div className={s.heroFoot}>{foot}</div>
    </div>
  );
}

/** Placeholder while a page's URL-specific content streams in: title, subline and a few rows. */
export function PageLoading() {
  return (
    <main className={b.page} aria-busy="true">
      <div className={cx(b.stack, b.g3)}>
        <Skeleton width="md" />
        <Skeleton width="lg" />
      </div>
      <div className={cx(b.stack, b.g2)}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} width="full" />
        ))}
      </div>
    </main>
  );
}

/** A short numbered how-to: a label and a few-word subline per step. The last step is marked in coral (the payoff). */
export function Steps({ items }: { items: { title: string; sub?: ReactNode }[] }) {
  return (
    <ol className={s.steps}>
      {items.map((it, i) => (
        <li key={it.title} className={cx(s.step, i === items.length - 1 && s.stepLast)}>
          <span className={s.stepNum}>{i + 1}</span>
          <span className={s.stepText}>
            <Text weight="medium">{it.title}</Text>
            {it.sub && <Text size="small" tone="muted">{it.sub}</Text>}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Tabs whose choice lives in the URL (`?tab=`): a Segmented bar of links, so only the open tab is rendered and
 * sent, and a tab can be linked to. Links keep the scroll position. Renders nothing for a single tab.
 */
export function TabLinks({ label, tabs }: { label: string; tabs: { label: string; href: string; on: boolean }[] }) {
  if (tabs.length < 2) return null;
  return (
    <div className={b.segWrap}>
      <nav aria-label={label} className={cx(b.seg, b.segMd)}>
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} scroll={false} aria-current={t.on ? "page" : undefined} className={cx(b.segBtn, b.segLink, t.on && b.segOn)}>
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/**
 * "25 of 1,051" and a Load more link that shows the next rows in place (`href` carries the larger count).
 * `table`: the footer of a flush table. Renders nothing once everything is shown.
 */
export function LoadMore({ shown, total, href, table }: { shown: number; total: number; href: string; table?: boolean }) {
  if (shown >= total) return null;
  return (
    <div className={table ? d.tablePager : b.between}>
      <Text size="small" tone="muted">{`${shown.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}`}</Text>
      <Button href={href} size="sm" stay>Load more</Button>
    </div>
  );
}
