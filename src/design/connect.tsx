"use client";

/** The coral connect card: a title, setup choices as a segmented control, and the chosen snippet with a copy button. */
import { Check, Copy } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import b from "./base.module.css";
import s from "./surfaces.module.css";
import { Segmented } from "./interactive";
import { cx, Text } from "./ui";

/** A one-line snippet that wraps on a narrow screen breaks only after a slash ("https:// openround.example/ api/ mcp"), never inside a word or between "//". */
function breakAtSlashes(code: string) {
  return code.split(/(?<=\/)(?!\/)/).flatMap((part, i) => (i ? [<wbr key={i} />, part] : [part]));
}

export function CopyCode({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);
  const multiline = code.includes("\n");
  return (
    <div className={s.code}>
      <pre className={multiline ? s.codeBlock : s.codeLine} tabIndex={0} aria-label={label}>
        <code>{multiline ? code : breakAtSlashes(code)}</code>
      </pre>
      <button
        type="button"
        className={s.codeCopy}
        aria-label={copied ? "Copied" : `Copy ${label}`}
        title={copied ? "Copied" : "Copy"}
        onClick={() => navigator.clipboard?.writeText(code).then(() => setCopied(true), () => {})}
      >
        {copied ? <Check className={b.iconSm} /> : <Copy className={b.iconSm} />}
      </button>
    </div>
  );
}

export function ConnectCard({ title, badge, snippets, tone = "accent" }: { title: string; badge?: ReactNode; snippets: { label: string; code: string }[]; tone?: "accent" | "black" }) {
  const [on, setOn] = useState(snippets[0].label);
  const current = snippets.find((x) => x.label === on) ?? snippets[0];
  return (
    <section className={cx(s.connect, tone === "black" && s.connectBlack)} aria-label={title}>
      <div className={s.connectHead}>
        <div className={s.connectTitle}>
          <Text as="h2" size="h3" weight="semibold">{title}</Text>
          {badge}
        </div>
        <div className={s.connectTabs}>
          <Segmented label="Setup" tone={tone === "black" ? "black" : "accent"} options={snippets.map((x) => x.label)} value={on} onChange={setOn} />
        </div>
      </div>
      <CopyCode code={current.code} label={`${current.label} setup`} />
    </section>
  );
}
