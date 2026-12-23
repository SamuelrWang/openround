/**
 * Primitives. Pages and the Playground both render these; variants are props and nothing takes a
 * className, so a page cannot drift from what the Playground shows. See README.md.
 */
import { ArrowDownRight, ArrowUpRight, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Children, type ComponentType, type ReactNode } from "react";
import b from "./base.module.css";
import { LogoImage } from "./logo-image";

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
/**
 * Auto-filling grid; `min` is the smallest column width. On phones, `phone={2}` keeps two compact columns instead
 * of one, and `phone="strip"` lays the items in one row that scrolls sideways (a run of cards that would
 * otherwise stack into a long column ahead of the page's main content).
 */
export function Grid({ min = "md", phone, children }: { min?: "xs" | "sm" | "md" | "lg"; phone?: 2 | "strip"; children: ReactNode }) {
  return <div className={cx(b.grid, min === "xs" ? b.gridXs : min === "sm" ? b.gridSm : min === "lg" ? b.gridLg : b.gridMd, phone === 2 && b.gridPhone2, phone === "strip" && b.gridStrip)}>{children}</div>;
}
/**
 * Main column plus a fixed side rail (children: main, then rail); stacks under 960u, main first. `lead` tops the
 * rail on wide screens and goes above the main column when stacked (the headline number). `asideFirst` puts the
 * whole rail on top when stacked (short rails only, such as a page's contents).
 */
export function Split({ asideFirst, lead, children }: { asideFirst?: boolean; lead?: ReactNode; children: ReactNode }) {
  if (!lead) return <div className={cx(b.split, asideFirst && b.splitAsideFirst)}>{children}</div>;
  const [main, ...rail] = Children.toArray(children);
  return (
    <div className={cx(b.split, b.splitLead)}>
      <div className={b.splitMain}>{main}</div>
      <div className={b.splitTop}>{lead}</div>
      <div className={b.splitRail}>{rail}</div>
    </div>
  );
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

/**
 * A pill button. `href` makes it a link; external URLs open in a new tab; `download` links straight to a file.
 * `disabled` takes the reason ("Needs sign-in"): the button greys out, ignores clicks and says why on hover.
 */
/**
 * `plain` with `href`: an ordinary same-tab link, never prefetched. For hrefs that act when visited (sign in,
 * sign out, checkout): next/link would prefetch them. mailto: links are always plain.
 */
export function Button({ variant = "secondary", size = "md", icon: Icon, iconEnd: IconEnd, href, download, plain, stay, submit, onClick, disabled, children }: { variant?: ButtonVariant; size?: "sm" | "md" | "lg"; icon?: LucideIcon; iconEnd?: LucideIcon; href?: string; download?: boolean; plain?: boolean; /** With an in-site `href`: keep the scroll position (Load more, Show all: the page grows in place). */ stay?: boolean; /** Submits the surrounding <form> (server-side POST, e.g. an OAuth consent). */ submit?: boolean; onClick?: () => void; disabled?: string; children: ReactNode }) {
  const className = cx(b.btn, BTN[variant], size === "sm" && b.btnSm, size === "lg" && b.btnLg);
  const body = (
    <>
      {Icon && <Icon className={size === "sm" ? b.iconSm : b.icon} />}
      {children}
      {IconEnd && <IconEnd className={size === "sm" ? b.iconSm : b.icon} />}
    </>
  );
  if (disabled)
    return (
      <Tooltip label={disabled} below>
        <button type="button" className={className} disabled>
          {body}
        </button>
      </Tooltip>
    );
  if (href && download)
    return (
      <a href={href} className={className} download>
        {body}
      </a>
    );
  if (href && (plain || href.startsWith("mailto:")))
    return (
      <a href={href} className={className}>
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
    <Link href={href} className={className} scroll={stay ? false : undefined}>
      {body}
    </Link>
  ) : (
    <button type={submit ? "submit" : "button"} className={className} onClick={onClick}>
      {body}
    </button>
  );
}

type IconType = LucideIcon | ComponentType<{ className?: string }>;

/** Round, icon only. `label` names it. With `href` it is a link (external URLs open in a new tab). */
export function IconButton({ icon: Icon, label, variant = "secondary", size = "md", href }: { icon: IconType; label: string; variant?: ButtonVariant; size?: "sm" | "md" | "lg"; href?: string }) {
  const className = cx(b.btn, b.btnSquare, BTN[variant], size === "sm" && b.btnSm, size === "lg" && b.btnLg);
  const icon = <Icon className={size === "sm" ? b.iconSm : b.icon} />;
  if (href)
    return (
      <a href={href} aria-label={label} title={label} className={className} {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}>
        {icon}
      </a>
    );
  return (
    <button type="button" aria-label={label} title={label} className={className}>
      {icon}
    </button>
  );
}

/** Brand marks for profile links (lucide no longer ships brand icons). Filled, currentColor. */
export function XMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" />
    </svg>
  );
}
export function LinkedInMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.064 2.064 0 1 1 0-4.128 2.064 2.064 0 0 1 0 4.128zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

export function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}
export function InstagramMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077" />
    </svg>
  );
}
export function YouTubeMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  );
}
/** A person's X and LinkedIn as icon links. Missing URLs render nothing. */
export function ProfileLinks({ name, x, linkedin, size = "sm" }: { name: string; x?: string; linkedin?: string; size?: "sm" | "md" }) {
  if (!x && !linkedin) return null;
  return (
    <span className={cx(b.row, b.g0)}>
      {x && <IconButton icon={XMark} href={x} label={`${name} on X`} variant="ghost" size={size} />}
      {linkedin && <IconButton icon={LinkedInMark} href={linkedin} label={`${name} on LinkedIn`} variant="ghost" size={size} />}
    </span>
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

/** A company stage or a round name. Series D and later, and growth rounds, share the D+ tone. "Other" says nothing, so it renders nothing. */
export function StageBadge({ stage }: { stage: Stage | string }) {
  if (stage === "Other") return null;
  return <Pill tone={STAGE_TONE[stage] ?? (/^Series [D-Z]$|^Growth$/.test(stage) ? "accent" : "well")}>{stage}</Pill>;
}

/** Marks a startup whose page lacks core facts (founders, funding, founded, HQ or about). Renders nothing otherwise. */
export function NeedsInfo({ show }: { show: boolean }) {
  return show ? <Pill tone="tint" dot>Needs info</Pill> : null;
}

/** A pill that navigates. The link wraps the pill so a touch screen can give it a 44px target the pill's clipping would cut off. */
export function PillLink({ href, tone = "well", strong, children }: { href: string; tone?: PillTone; strong?: boolean; children: ReactNode }) {
  return (
    <Link href={href} className={b.pillHit}>
      <span className={cx(b.pill, PILL[tone], strong && b.wSemibold)}>{children}</span>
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

const LOGO_SIZE = { sm: b.logoSm, md: undefined, lg: b.logoLg, xl: b.logoXl } as const;

/**
 * Company mark: rounded square. People: `face`, a circle. `src` shows the stored logo (or, for a
 * contributor, their GitHub avatar, cropped to fill the circle); the monogram is the fallback.
 */
export function Logo({ name, hue = "ink", size = "md", face, src }: { name: string; hue?: Hue; size?: "sm" | "md" | "lg" | "xl"; face?: boolean; src?: string | null }) {
  const monogram = (
    <span className={cx(b.logo, HUE[hue], LOGO_SIZE[size], face && b.face)} aria-hidden>
      {face && size === "sm" ? name[0].toUpperCase() : initialsOf(name)}
    </span>
  );
  return src ? <LogoImage src={src} className={cx(b.logo, b.logoImg, LOGO_SIZE[size], face && b.face)} fallback={monogram} /> : monogram;
}

export function Identity({ name, sub, hue, size = "md", href, end, face, logo }: { name: string; sub?: ReactNode; hue?: Hue; size?: "sm" | "md" | "lg"; href?: string; end?: ReactNode; face?: boolean; logo?: string | null }) {
  const nameEl = <Text size={size === "lg" ? "h3" : size === "sm" ? "small" : "body"} weight="medium" truncate>{name}</Text>;
  return (
    <div className={cx(b.row, size === "sm" ? b.g2 : b.g3, href && b.identityLinked)}>
      <Logo name={name} hue={hue} size={size} face={face} src={logo} />
      <div className={b.stack}>
        <div className={cx(b.row, b.g2)}>
          {href ? <Link href={href} className={cx(b.link, b.identityLink)}>{nameEl}</Link> : nameEl}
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

/** `as="h1"` when the empty state is the whole page (the 404), so the page still has its heading. */
export function EmptyState({ icon: Icon, title, sub, action, as = "span" }: { icon: LucideIcon; title: string; sub?: string; action?: ReactNode; as?: "span" | "h1" | "h2" }) {
  return (
    <div className={b.empty}>
      <span className={b.emptyIcon}>
        <Icon className={b.icon} />
      </span>
      <Stack gap={1}>
        <Text as={as} size="lead" weight="medium">{title}</Text>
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
      {paragraphs.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </div>
  );
}
