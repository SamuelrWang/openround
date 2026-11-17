/** Figures and charts. Hand-drawn SVG on the tokens; every chart takes plain data, not config. */
import type { ReactNode } from "react";
import b from "./base.module.css";
import d from "./data.module.css";
import { cx } from "./ui";

/* Figure: big light numeral, small muted label */
export function Figure({ value, unit, label, size = "num", onInk, center, end }: { value: string; unit?: string; label?: ReactNode; size?: "lead" | "num" | "display"; onInk?: boolean; center?: boolean; end?: ReactNode }) {
  return (
    <div className={cx(d.figure, center && d.figureCenter)}>
      <div className={cx(d.figureLine, center && b.row)}>
        <span className={cx(b.t, size === "lead" ? cx(b.h2, b.wLight) : b[size], onInk ? b.toneOnInk : b.toneText)}>
          {value}
          {unit && <span className={d.figureUnit}>{unit}</span>}
        </span>
        {end}
      </div>
      {label && <span className={cx(b.small, onInk ? b.toneOnInkMuted : b.toneMuted)}>{label}</span>}
    </div>
  );
}

/* Sparkline */
function path(values: number[], w: number, h: number, pad = 2) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = (w - pad * 2) / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => [pad + i * step, pad + (h - pad * 2) * (1 - (v - min) / span)] as const);
  return { pts, d: pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ") };
}

export function Sparkline({ values, tone, width = 72, height = 22 }: { values: number[]; tone?: "positive" | "negative" | "ink"; width?: number; height?: number }) {
  const t = tone ?? (values[values.length - 1] >= values[0] ? "positive" : "negative");
  const { d: line, pts } = path(values, width, height);
  const [lx, ly] = pts[pts.length - 1];
  const cls = t === "positive" ? d.sparkPositive : t === "negative" ? d.sparkNegative : d.sparkInk;
  return (
    <svg className={d.svgFixed} style={{ width: `calc(${width} * var(--u))`, height: `calc(${height} * var(--u))` }} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <path d={line} className={cls} />
      <circle cx={lx} cy={ly} r={2} className={cx(d.dotEnd, cls)} />
    </svg>
  );
}

/* Barcode histogram: thin pill bars; bars at index >= hotFrom are coral */
export function Barcode({ values, hotFrom, size = "md", onInk, axis }: { values: number[]; hotFrom?: number; size?: "sm" | "md" | "lg"; onInk?: boolean; axis?: [string, string] }) {
  const max = Math.max(...values) || 1;
  const from = hotFrom ?? Math.floor(values.length * 0.45);
  return (
    <div className={b.stack}>
      <div className={cx(d.barcode, size === "sm" && d.barcodeSm, size === "lg" && d.barcodeTall, onInk && d.barcodeOnInk)} role="img" aria-label={`${values.length} bars, peak ${max}`}>
        {values.map((v, i) => (
          <span key={i} className={cx(d.barcodeBar, i >= from && d.barcodeHot)} style={{ height: `${Math.max(6, (v / max) * 100)}%` }} />
        ))}
      </div>
      {axis && (
        <div className={d.barcodeAxis}>
          <span>{axis[0]}</span>
          <span>{axis[1]}</span>
        </div>
      )}
    </div>
  );
}

/* Dot burst: one ray per period, dots per ray = that period's count (bucketed to 1..5) */
function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}
export function DotBurst({ values, children }: { values: number[]; children?: ReactNode }) {
  const max = Math.max(...values) || 1;
  const rand = seeded(7);
  const dots: { x: number; y: number; dim: boolean }[] = [];
  values.forEach((v, i) => {
    const a = (i / values.length) * Math.PI * 2 + (rand() - 0.5) * 0.12;
    const n = Math.max(1, Math.round((v / max) * 5));
    for (let k = 0; k < n; k++) {
      const r = 58 + k * 9 + rand() * 3;
      const j = (rand() - 0.5) * 0.08;
      dots.push({ x: 100 + r * Math.sin(a + j), y: 100 - r * Math.cos(a + j), dim: k === n - 1 && n < 3 });
    }
  });
  return (
    <div className={d.burst}>
      <svg className={d.svg} viewBox="0 0 200 200" aria-hidden>
        {dots.map((p, i) => (
          <circle key={i} cx={p.x.toFixed(2)} cy={p.y.toFixed(2)} r={2.6} className={p.dim ? d.burstDotDim : d.burstDot} />
        ))}
      </svg>
      {children && <div className={d.burstCenter}>{children}</div>}
    </div>
  );
}

/* Arc gauge: 260° sweep; black up to `split`, coral from split to `value`; tick dots mark the scale */
const SWEEP = 260;
const START = -130;
function pt(r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [100 + r * Math.sin(a), 100 - r * Math.cos(a)];
}
function arc(r: number, from: number, to: number) {
  const [x1, y1] = pt(r, from);
  const [x2, y2] = pt(r, to);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
export function ArcGauge({ value, split, ticks = 9, children }: { value: number; split: number; ticks?: number; children?: ReactNode }) {
  const v = START + SWEEP * Math.min(1, Math.max(0, value));
  const s = START + SWEEP * Math.min(value, split);
  const gap = 10;
  const [n1x, n1y] = pt(58, v);
  const [n2x, n2y] = pt(68, v);
  return (
    <div className={d.gauge}>
      <svg className={d.svg} viewBox="0 6 200 172" aria-hidden>
        {Array.from({ length: ticks }, (_, i) => {
          const [x, y] = pt(92, START + (SWEEP * i) / (ticks - 1));
          return <circle key={i} cx={x.toFixed(2)} cy={y.toFixed(2)} r={1.8} className={d.gaugeTick} />;
        })}
        {s - START > 2 && <path d={arc(76, START, s - (v > s ? gap / 2 : 0))} className={d.gaugeTrackDark} strokeWidth={6} />}
        {v - s > gap && <path d={arc(76, s + gap / 2, v)} className={d.gaugeTrackAccent} strokeWidth={6} />}
        <line x1={n1x} y1={n1y} x2={n2x} y2={n2y} className={d.gaugeNeedle} strokeWidth={2.2} />
      </svg>
      {children && <div className={d.gaugeCenter}>{children}</div>}
    </div>
  );
}

/* Vertical bars */
export function BarChart({ data, showValues }: { data: { label: string; value: number; tone?: "on" | "accent" }[]; showValues?: boolean }) {
  const max = Math.max(...data.map((x) => x.value)) || 1;
  return (
    <div className={d.bars} role="img" aria-label={data.map((x) => `${x.label} ${x.value}`).join(", ")}>
      {data.map((x) => (
        <div key={x.label} className={d.barCol} title={`${x.label}: ${x.value}`}>
          {showValues && <span className={d.barValue}>{x.value}</span>}
          <span className={cx(d.barFill, x.tone === "on" && d.barFillOn, x.tone === "accent" && d.barFillAccent)} style={{ height: `${(x.value / max) * 82}%` }} />
          <span className={d.barLabel}>{x.label}</span>
        </div>
      ))}
    </div>
  );
}

/* Horizontal share bars */
export function ShareBars({ data, format = (n) => String(n) }: { data: { label: string; value: number; accent?: boolean }[]; format?: (n: number) => string }) {
  const max = Math.max(...data.map((x) => x.value)) || 1;
  return (
    <div className={b.stack + " " + b.g3}>
      {data.map((x) => (
        <div key={x.label} className={d.hbar}>
          <span className={b.toneText2}>{x.label}</span>
          <span className={d.hbarTrack}>
            <span className={cx(d.hbarFill, x.accent && d.hbarFillAccent)} style={{ width: `${(x.value / max) * 100}%`, display: "block" }} />
          </span>
          <span className={b.wMedium}>{format(x.value)}</span>
        </div>
      ))}
    </div>
  );
}

/* Line chart: lines stretch with the box; labels stay HTML so type never scales */
export function LineChart({ series, xLabels, yFormat = (n) => String(n) }: { series: { name: string; values: number[]; tone: "ink" | "accent" | "muted"; area?: boolean }[]; xLabels: string[]; yFormat?: (n: number) => string }) {
  const W = 100;
  const H = 100;
  const all = series.flatMap((s) => s.values);
  const max = Math.max(...all) * 1.08;
  const n = series[0].values.length;
  const x = (i: number) => (i * W) / (n - 1);
  const y = (v: number) => H * (1 - v / max);
  const ticks = [1, 0.75, 0.5, 0.25, 0];
  const last = series[0].values[n - 1];
  return (
    <div className={d.line} role="img" aria-label={series.map((s) => s.name).join(" vs ")}>
      <div className={d.lineY}>
        {ticks.map((t) => (
          <span key={t}>{yFormat(max * t)}</span>
        ))}
      </div>
      <div className={d.linePlot}>
        <svg className={d.lineSvg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
          {ticks.map((t) => (
            <line key={t} x1={0} x2={W} y1={H * (1 - t)} y2={H * (1 - t)} className={d.grid} />
          ))}
          {series.map((s) => {
            const line = s.values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(v).toFixed(2)}`).join(" ");
            return (
              <g key={s.name}>
                {s.area && <path d={`${line} L${W} ${H} L0 ${H} Z`} className={s.tone === "accent" ? d.areaAccent : d.areaInk} />}
                <path d={line} className={s.tone === "accent" ? d.lineAccent : s.tone === "muted" ? d.lineMuted : d.lineInk} />
              </g>
            );
          })}
        </svg>
        <span className={d.lineDot} style={{ top: `${(1 - last / max) * 100}%` }} />
      </div>
      <span />
      <div className={d.lineX}>
        {xLabels.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </div>
    </div>
  );
}

/* Heatmap: values bucket into the ink ramp; the single peak cell is coral */
export function Heatmap({ rows, cols, values }: { rows: string[]; cols: string[]; values: number[][] }) {
  const flat = values.flat();
  const max = Math.max(...flat) || 1;
  const peak = flat.indexOf(max);
  const RAMP = [d.h0, d.h1, d.h2, d.h3, d.h4];
  return (
    <div className={b.stack + " " + b.g3}>
      <div className={d.heat} style={{ gridTemplateColumns: `auto repeat(${cols.length}, minmax(0, 1fr))` }}>
        <span />
        {cols.map((c) => (
          <span key={c} className={d.heatCol}>{c}</span>
        ))}
        {rows.map((r, ri) => (
          <div key={r} style={{ display: "contents" }}>
            <span className={d.heatLabel}>{r}</span>
            {values[ri].map((v, ci) => (
              <span key={ci} title={`${r} · ${cols[ci]}: ${v}`} className={cx(d.heatCell, ri * cols.length + ci === peak ? d.hHot : RAMP[Math.min(4, Math.floor((v / max) * 5))])} />
            ))}
          </div>
        ))}
      </div>
      <div className={d.legend}>
        <span>Fewer</span>
        {RAMP.map((c) => (
          <span key={c} className={cx(d.legendSwatch, c)} />
        ))}
        <span>More</span>
        <span className={cx(d.legendSwatch, d.hHot)} />
        <span>Peak</span>
      </div>
    </div>
  );
}

/* Treemap (squarified) */
type Rect = { x: number; y: number; w: number; h: number };
function worst(row: number[], side: number) {
  const sum = row.reduce((a, c) => a + c, 0);
  const mx = Math.max(...row);
  const mn = Math.min(...row);
  return Math.max((side * side * mx) / (sum * sum), (sum * sum) / (side * side * mn));
}
function squarify(areas: number[], rect: Rect): Rect[] {
  const out: Rect[] = [];
  let r = { ...rect };
  let row: number[] = [];
  const flush = () => {
    const sum = row.reduce((a, c) => a + c, 0);
    if (r.w >= r.h) {
      const w = sum / r.h;
      let yy = r.y;
      for (const a of row) {
        out.push({ x: r.x, y: yy, w, h: a / w });
        yy += a / w;
      }
      r = { x: r.x + w, y: r.y, w: r.w - w, h: r.h };
    } else {
      const h = sum / r.w;
      let xx = r.x;
      for (const a of row) {
        out.push({ x: xx, y: r.y, w: a / h, h });
        xx += a / h;
      }
      r = { x: r.x, y: r.y + h, w: r.w, h: r.h - h };
    }
    row = [];
  };
  for (const a of areas) {
    const side = Math.min(r.w, r.h);
    if (row.length === 0 || worst([...row, a], side) <= worst(row, side)) row.push(a);
    else {
      flush();
      row.push(a);
    }
  }
  if (row.length) flush();
  return out;
}
const TREE_TONE = { ink: d.treeInk, ink2: d.treeInk2, ink3: d.treeInk3, accent: d.treeAccent, tint: d.treeTint, well: d.treeWell } as const;
export function Treemap({ items, format = (n) => String(n) }: { items: { name: string; value: number; tone: keyof typeof TREE_TONE }[]; format?: (n: number) => string }) {
  const sorted = [...items].sort((a, c) => c.value - a.value);
  const total = sorted.reduce((a, c) => a + c.value, 0);
  const W = 210;
  const H = 100;
  const rects = squarify(
    sorted.map((i) => (i.value / total) * W * H),
    { x: 0, y: 0, w: W, h: H },
  );
  return (
    <div className={d.tree} role="img" aria-label={sorted.map((i) => `${i.name} ${format(i.value)}`).join(", ")}>
      {sorted.map((it, i) => {
        const r = rects[i];
        const showName = r.w >= 30 && r.h >= 22;
        const showValue = showName && r.h >= 38;
        return (
          <div key={it.name} className={d.treeCell} style={{ left: `${(r.x / W) * 100}%`, top: `${(r.y / H) * 100}%`, width: `${(r.w / W) * 100}%`, height: `${(r.h / H) * 100}%` }} title={`${it.name}: ${format(it.value)}`}>
            <div className={cx(d.treeInner, TREE_TONE[it.tone])}>
              {showName && <span className={d.treeName}>{it.name}</span>}
              {showValue && <span className={d.treeValue}>{format(it.value)}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* Meter: parts of a whole in one bar */
const METER = { ink: "var(--ink)", accent: "var(--accent)", sky: "var(--info-fill)", green: "var(--positive-fill)", well: "var(--well-strong)" } as const;
export function Meter({ parts }: { parts: { value: number; tone: keyof typeof METER; label: string }[] }) {
  const total = parts.reduce((a, c) => a + c.value, 0) || 1;
  return (
    <div className={d.meter} role="img" aria-label={parts.map((p) => `${p.label} ${Math.round((p.value / total) * 100)}%`).join(", ")}>
      {parts.map((p) => (
        <span key={p.label} className={d.meterSeg} style={{ width: `${(p.value / total) * 100}%`, background: METER[p.tone] }} title={p.label} />
      ))}
    </div>
  );
}
