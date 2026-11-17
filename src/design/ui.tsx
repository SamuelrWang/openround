/**
 * Primitives. Pages and the Playground both render these; variants are props and nothing takes a
 * className, so a page cannot drift from what the Playground shows. See README.md.
 */
import { ArrowDownRight, ArrowUpRight, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import b from "./base.module.css";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/* Text */
type TextSize = "micro" | "small" | "body" | "lead" | "h3" | "h2" | "h1" | "num" | "display";
type TextTone = "text" | "text2" | "muted" | "faint" | "onInk" | "onInkMuted" | "accent" | "positive" | "negative";
type Weight = "light" | "regular" | "medium" | "semibold";
const TONE: Record<TextTone, string> = { text: b.toneText, text2: b.toneText2, muted: b.toneMuted, faint: b.toneFaint, onInk: b.toneOnInk, onInkMuted: b.toneOnInkMuted, accent: b.toneAccent, positive: b.tonePositive, negative: b.toneNegative };
const WEIGHT: Record<Weight, string> = { light: b.wLight, regular: b.wRegular, medium: b.wMedium, semibold: b.wSemibold };

export function Text({ size = "body", tone, weight, as = "span", truncate, upper, children }: { size?: TextSize; tone?: TextTone; weight?: Weight; as?: "span" | "p" | "h1" | "h2" | "h3" | "div"; truncate?: boolean; upper?: boolean; children: ReactNode }) {
  const Tag = as;
  return <Tag className={cx(b.t, b[size], tone && TONE[tone], weight && WEIGHT[weight], truncate && b.truncate, upper && b.upper)}>{children}</Tag>;
}

/* Layout */
type Gap = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
const GAP: Record<Gap, string> = { 0: b.g0, 1: b.g1, 2: b.g2, 3: b.g3, 4: b.g4, 5: b.g5, 6: b.g6, 7: b.g7, 8: b.g8 };

export function Stack({ gap = 3, children }: { gap?: Gap; children: ReactNode }) {
  return <div className={cx(b.stack, GAP[gap])}>{children}</div>;
}
export function Row({ gap = 2, wrap, align, children }: { gap?: Gap; wrap?: boolean; align?: "start" | "end" | "baseline"; children: ReactNode }) {
  return <div className={cx(b.row, GAP[gap], wrap && b.wrap, align === "start" && b.alignStart, align === "end" && b.alignEnd, align === "baseline" && b.alignBaseline)}>{children}</div>;
}
export function Between({ children }: { children: ReactNode }) {
  return <div className={b.between}>{children}</div>;
}
export function Grow({ children }: { children: ReactNode }) {
  return <div className={b.grow}>{children}</div>;
}
/** Auto-filling grid; `min` is the smallest column width. */
export function Grid({ min = "md", children }: { min?: "xs" | "sm" | "md" | "lg"; children: ReactNode }) {
  return <div className={cx(b.grid, min === "xs" ? b.gridXs : min === "sm" ? b.gridSm : min === "lg" ? b.gridLg : b.gridMd)}>{children}</div>;
}
/** Main column plus a fixed side rail; stacks under 960u. `asideFirst` puts the rail on top when stacked. */
export function Split({ asideFirst, children }: { asideFirst?: boolean; children: ReactNode }) {
  return <div className={cx(b.split, asideFirst && b.splitAsideFirst)}>{children}</div>;
}
export function Page({ children }: { children: ReactNode }) {
  return <main className={b.page}>{children}</main>;
}
export function Divider({ onInk, vertical }: { onInk?: boolean; vertical?: boolean }) {
  return vertical ? <span className={b.vdivider} /> : <hr className={cx(b.divider, onInk && b.dividerOnInk)} />;
}

/* Buttons */
type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "onInk";
const BTN: Record<ButtonVariant, string | undefined> = { primary: b.btnPrimary, accent: b.btnAccent, secondary: undefined, ghost: b.btnGhost, onInk: b.btnOnInk };

/** A pill button. `href` makes it a link; external URLs open in a new tab; `download` links straight to a file. */
export function Button({ variant = "secondary", size = "md", icon: Icon, iconEnd: IconEnd, href, download, children }: { variant?: ButtonVariant; size?: "sm" | "md" | "lg"; icon?: LucideIcon; iconEnd?: LucideIcon; href?: string; download?: boolean; children: ReactNode }) {
  const className = cx(b.btn, BTN[variant], size === "sm" && b.btnSm, size === "lg" && b.btnLg);
  const body = (
    <>
      {Icon && <Icon className={size === "sm" ? b.iconSm : b.icon} />}
      {children}
      {IconEnd && <IconEnd className={size === "sm" ? b.iconSm : b.icon} />}
    </>
  );
  if (href && download)
    return (
      <a href={href} className={className} download>
        {body}
      </a>
    );
  if (href?.startsWith("http"))
    return (
      <a href={href} className={className} target="_blank" rel="noreferrer">
        {body}
      </a>
    );
  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <button type="button" className={className}>
      {body}
    </button>
  );
}

/** Round, icon only. `label` names it. */
export function IconButton({ icon: Icon, label, variant = "secondary", size = "md" }: { icon: LucideIcon; label: string; variant?: ButtonVariant; size?: "sm" | "md" | "lg" }) {
  return (
    <button type="button" aria-label={label} title={label} className={cx(b.btn, b.btnSquare, BTN[variant], size === "sm" && b.btnSm, size === "lg" && b.btnLg)}>
      <Icon className={size === "sm" ? b.iconSm : b.icon} />
    </button>
  );
}

/* Pills */
export type PillTone = "well" | "positive" | "negative" | "info" | "accent" | "tint" | "ink" | "black" | "outline" | "onInk";
const PILL: Record<PillTone, string | undefined> = { well: undefined, positive: b.pillPositive, negative: b.pillNegative, info: b.pillInfo, accent: b.pillAccent, tint: b.pillTint, ink: b.pillInk, black: b.pillBlack, outline: b.pillOutline, onInk: b.pillOnInk };

export function Pill({ tone = "well", size = "sm", dot, children }: { tone?: PillTone; size?: "sm" | "md"; dot?: boolean; children: ReactNode }) {
  return (
    <span className={cx(b.pill, PILL[tone], size === "md" && b.pillMd)}>
      {dot && <span className={b.pillDot} />}
      {children}
    </span>
  );
}

/** Signed change. As a pill it mirrors the reference's "+ 12%". */
export function Delta({ value, unit = "%", pill, onAccent }: { value: number; unit?: string; pill?: boolean; onAccent?: boolean }) {
  const up = value >= 0;
  const text = `${up ? "+" : "−"} ${Math.abs(value).toLocaleString("en-US", { maximumFractionDigits: 1 })}${unit}`;
  if (pill) return <Pill tone={onAccent ? "accent" : up ? "positive" : "negative"}>{text}</Pill>;
  const Arrow = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cx(b.row, b.inline, b.g0, b.small, b.wMedium, up ? b.tonePositive : b.toneNegative)}>
      <Arrow className={b.iconSm} />
      {text.replace(/^[+−] /, "")}
    </span>
  );
}

export const STAGES = ["Pre-seed", "Seed", "Series A", "Series B", "Series C", "Series D+", "Public", "Acquired", "Undisclosed"] as const;
export type Stage = (typeof STAGES)[number];
const STAGE_TONE: Record<string, PillTone> = { "Pre-seed": "outline", Seed: "well", "Series A": "info", "Series B": "positive", "Series C": "tint", "Series D+": "accent", Public: "ink", Acquired: "black", Undisclosed: "outline", Debt: "outline", Grant: "outline", Other: "well" };

/** A company stage or a round name. Series D and later, and growth rounds, share the D+ tone. */
export function StageBadge({ stage }: { stage: Stage | string }) {
  return <Pill tone={STAGE_TONE[stage] ?? (/^Series [D-Z]$|^Growth$/.test(stage) ? "accent" : "well")}>{stage}</Pill>;
}

/** A pill that navigates. */
export function PillLink({ href, tone = "well", strong, children }: { href: string; tone?: PillTone; strong?: boolean; children: ReactNode }) {
  return (
    <Link href={href} className={cx(b.pill, PILL[tone], strong && b.wSemibold)}>
      {children}
    </Link>
  );
}

/* Identity */
export type Hue = "ink" | "coral" | "black" | "sky" | "green" | "pink" | "well";
const HUE: Record<Hue, string> = { ink: b.hueInk, coral: b.hueCoral, black: b.hueBlack, sky: b.hueSky, green: b.hueGreen, pink: b.huePink, well: b.hueWell };
export function initialsOf(name: string) {
  const words = name.split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2)).toUpperCase();
}

/** Company mark: rounded square. People: `face`, a circle. `src` shows the stored logo; the monogram is the fallback. */
export function Logo({ name, hue = "ink", size = "md", face, src }: { name: string; hue?: Hue; size?: "sm" | "md" | "lg"; face?: boolean; src?: string | null }) {
  if (src)
    return (
      <span className={cx(b.logo, b.logoImg, size === "sm" && b.logoSm, size === "lg" && b.logoLg, face && b.face)} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element -- small static files from public/logos */}
        <img src={src} alt="" loading="lazy" decoding="async" />
      </span>
    );
  return (
    <span className={cx(b.logo, HUE[hue], size === "sm" && b.logoSm, size === "lg" && b.logoLg, face && b.face)} aria-hidden>
      {face && size === "sm" ? name[0].toUpperCase() : initialsOf(name)}
    </span>
  );
}

export function Identity({ name, sub, hue, size = "md", href, end, face, logo }: { name: string; sub?: ReactNode; hue?: Hue; size?: "sm" | "md" | "lg"; href?: string; end?: ReactNode; face?: boolean; logo?: string | null }) {
  const nameEl = <Text size={size === "lg" ? "h3" : size === "sm" ? "small" : "body"} weight="medium" truncate>{name}</Text>;
  return (
    <div className={cx(b.row, size === "sm" ? b.g2 : b.g3)}>
      <Logo name={name} hue={hue} size={size} face={face} src={logo} />
      <div className={b.stack}>
        <div className={cx(b.row, b.g2)}>
          {href ? <Link href={href} className={b.link}>{nameEl}</Link> : nameEl}
          {end}
        </div>
        {sub && <Text size={size === "sm" ? "micro" : "small"} tone="muted" truncate>{sub}</Text>}
      </div>
    </div>
  );
}

/** Overlapping people (circles) or, with `square`, company marks. */
export function AvatarStack({ people, max = 4, size = "sm", square }: { people: { name: string; hue?: Hue; logo?: string | null }[]; max?: number; size?: "sm" | "md"; square?: boolean }) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <span className={b.stackFaces} title={people.map((p) => p.name).join(", ")}>
      {shown.map((p) => (
        <Logo key={p.name} name={p.name} hue={p.hue ?? "well"} size={size} face={!square} src={p.logo} />
      ))}
      {rest > 0 && <span className={cx(b.logo, !square && b.face, b.more, size === "sm" && b.logoSm)}>+{rest}</span>}
    </span>
  );
}

/* Inputs */
export function SearchField({ placeholder = "Search", kbd = "⌘K" }: { placeholder?: string; kbd?: string }) {
  return (
    <label className={b.search}>
      <Search className={b.icon} />
      <input className={b.searchInput} placeholder={placeholder} aria-label={placeholder} />
      {kbd && <span className={b.kbd}>{kbd}</span>}
    </label>
  );
}

/* Feedback */
export function Tooltip({ label, sub, open, below, children }: { label: ReactNode; sub?: ReactNode; open?: boolean; below?: boolean; children: ReactNode }) {
  return (
    <span className={cx(b.tipWrap, open && b.tipOpen, below && b.tipBelow)}>
      {children}
      <span role="tooltip" className={b.tip}>
        <span>{label}</span>
        {sub && <span className={b.tipSub}>{sub}</span>}
      </span>
    </span>
  );
}

const SKEL_W = { xs: 40, sm: 72, md: 120, lg: 180, full: 0 } as const;
export function Skeleton({ width = "md", shape = "line" }: { width?: keyof typeof SKEL_W; shape?: "line" | "box" | "circle" }) {
  const w = SKEL_W[width];
  const dim = shape === "line" ? { width: w ? `calc(${w} * var(--u))` : "100%" } : { width: "calc(32 * var(--u))", height: "calc(32 * var(--u))" };
  return <span className={cx(b.skel, shape === "box" && b.skelBox, shape === "circle" && b.skelRound)} style={dim} />;
}

export function EmptyState({ icon: Icon, title, sub, action }: { icon: LucideIcon; title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className={b.empty}>
      <span className={b.emptyIcon}>
        <Icon className={b.icon} />
      </span>
      <Stack gap={1}>
        <Text size="lead" weight="medium">{title}</Text>
        {sub && <Text size="small" tone="muted">{sub}</Text>}
      </Stack>
      {action}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <span className={b.kbd}>{children}</span>;
}

/** Long-form text: paragraphs at a readable measure. */
export function Prose({ paragraphs }: { paragraphs: string[] }) {
  return (
    <div className={b.prose}>
      {paragraphs.map((p) => (
        <p key={p.slice(0, 32)}>{p}</p>
      ))}
    </div>
  );
}
