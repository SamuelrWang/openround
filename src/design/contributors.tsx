"use client";

/**
 * Contributor leaderboard: a window switch (all time / 30 days / 7 days), the top three on a podium,
 * the rest as ranked rows. Rows come from src/data/contributors.ts; this file only draws them.
 */
import { Info, Trophy } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Segmented } from "./interactive";
import s from "./surfaces.module.css";
import { day } from "./ui-blocks";
import { CardHead, List, ListRow, ValueCol } from "./ui-page";
import { cx, EmptyState, IconButton, Identity, Logo, Pill, Row, Text, Tooltip } from "./ui";

export interface Contributor {
  key: string;
  name: string;
  avatar?: string;
  url?: string;
  /** Their Openround profile (/u/<handle>). Wins over `url`, which is the external GitHub page. */
  profile?: string;
  score: number;
  contributions: number;
  startupsAdded: number;
  lastActive: string;
}

const WINDOWS = { "All time": "all", "30 days": "month", "7 days": "week" } as const;
type WindowLabel = keyof typeof WINDOWS;
type Boards = Record<(typeof WINDOWS)[WindowLabel], Contributor[]>;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "4 PRs · 2 startups" (startups added) — what they did, in the unit the source counts. */
function did(c: Contributor, unit: string) {
  return [plural(c.contributions, unit), c.startupsAdded ? plural(c.startupsAdded, "startup") : null].filter(Boolean).join(" · ");
}

function Podium({ top, unit }: { top: Contributor[]; unit: string }) {
  return (
    <div className={s.podium}>
      {top.map((c, i) => {
        const body = (
          <>
            <span className={s.podiumRank}>
              <Pill tone={i === 0 ? "accent" : "well"}>#{i + 1}</Pill>
            </span>
            <span className={s.podiumFace}>
              <Logo name={c.name} hue={i === 0 ? "coral" : "well"} size="xl" face src={c.avatar} />
            </span>
            <span className={s.podiumText}>
              <span className={s.podiumName}>{c.name}</span>
              <span className={s.podiumSub}>{did(c, unit)}</span>
            </span>
            <span className={s.podiumScore}>{c.score.toLocaleString("en-US")}</span>
          </>
        );
        const className = cx(s.podiumCard, i === 0 && s.podiumFirst);
        const label = `${c.name}, rank ${i + 1}, ${c.score} points`;
        if (c.profile)
          return (
            <Link key={c.key} href={c.profile} className={className} aria-label={label}>
              {body}
            </Link>
          );
        return c.url ? (
          <a key={c.key} href={c.url} target="_blank" rel="noreferrer" className={className} aria-label={label}>
            {body}
          </a>
        ) : (
          <div key={c.key} className={className}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

export function ContributorBoard({ boards, formula, sub, unit = "PR", empty, max = 50 }: { boards: Boards; formula: string; sub?: string; unit?: string; empty?: ReactNode; max?: number }) {
  const [win, setWin] = useState<WindowLabel>("All time");
  const rows = boards[WINDOWS[win]].slice(0, max);
  const none = boards.all.length === 0;
  return (
    <>
      <CardHead
        pad
        title="Leaderboard"
        sub={sub}
        end={
          <Row gap={1}>
            {!none && <Segmented label="Time window" options={Object.keys(WINDOWS) as WindowLabel[]} value={win} onChange={setWin} />}
            <Tooltip label="Score" sub={formula} below>
              <IconButton icon={Info} label="How scores work" variant="ghost" size="sm" />
            </Tooltip>
          </Row>
        }
      />
      {rows.length === 0 ? (
        <EmptyState icon={Trophy} title={none ? "No contributors yet" : `Nobody in the last ${win}`} sub={none ? "First merged PR takes #1" : "Any merged PR puts you here"} action={empty} />
      ) : (
        <>
          <Podium top={rows.slice(0, 3)} unit={unit} />
          {rows.length > 3 && (
            <List>
              {rows.slice(3).map((c, i) => (
                <ListRow key={c.key} rank={i + 4} end={<ValueCol value={c.score.toLocaleString("en-US")} sub={<Text size="micro" tone="muted">{plural(c.contributions, unit)}</Text>} />}>
                  <Identity name={c.name} face logo={c.avatar} hue="well" href={c.profile ?? c.url} sub={`Active ${day(c.lastActive.slice(0, 10))}`} />
                </ListRow>
              ))}
            </List>
          )}
        </>
      )}
    </>
  );
}
