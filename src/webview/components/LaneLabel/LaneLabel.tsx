import type { ReactNode } from "react";
import { Button } from "../Button/Button.tsx";
import { cx } from "../cx.ts";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import s from "./LaneLabel.module.css";

export interface LaneStatsModel {
  /** A count and what it counts: "317" and the plural name (the names come from the process). */
  counts: readonly { value: string; label: string; alert?: boolean }[];
  /** Working days. */
  days: string;
  tip: string;
}

export interface LaneLabelProps {
  /** The name, in the sans font like every title. */
  name: string;
  /** Left of the name: an avatar. */
  lead?: ReactNode;
  /** The name is a button that folds the lane: `folded` says which way the triangle points. */
  onToggle?: () => void;
  folded?: boolean;
  /** A line under the name, quiet. */
  sub?: string;
  /** The teams of a person, under the sub-title. */
  teams?: readonly string[];
  stats?: LaneStatsModel;
  /** The share of the days Done: the bar of 64 px and "53% done". */
  progress?: { pct: number; tip: string };
  lines?: readonly { text: string; alert?: boolean }[];
  /** A small button under the lines ("Show more", "Show less"). */
  action?: { text: string; onClick: () => void };
}

/**
 * The label of a lane, fixed at the left while the lane scrolls: its name and what is known of it. Its content also
 * sticks under the axis while the lane scrolls up, so a tall lane keeps saying whose cards are shown.
 */
export function LaneLabel({
  name,
  lead,
  onToggle,
  folded = false,
  sub,
  teams = [],
  stats,
  progress,
  lines = [],
  action,
}: LaneLabelProps) {
  const title = <b>{name}</b>;
  return (
    <div className={s.label}>
      <div className={s.stick}>
        {onToggle ? (
          <Button
            variant="raw"
            inline
            folds={folded ? "closed" : "open"}
            onClick={onToggle}
            title="Click to fold or unfold the lane"
          >
            <span className={s.name}>
              <span className={s.caret} aria-hidden="true">
                {folded ? "▸" : "▾"}
              </span>
              {title}
            </span>
          </Button>
        ) : (
          <span className={s.name}>
            {lead}
            {title}
          </span>
        )}
        {sub && <span className={s.sub}>{sub}</span>}
        {teams.length > 0 && (
          <span className={s.teams}>
            {teams.map((team) => (
              <TeamBadge key={team} name={team} size="sm" />
            ))}
          </span>
        )}
        {stats && (
          <span className={s.stats} title={stats.tip}>
            {stats.counts.map((count) => (
              <span key={count.label}>
                <b className={cx(count.alert && s.alertCount)}>{count.value}</b> {count.label}
              </span>
            ))}
            <span>
              <b>{stats.days}</b>d
            </span>
          </span>
        )}
        {progress && (
          <span className={s.stats} title={progress.tip}>
            <span className={s.bar}>
              <span className={s.fill} style={{ width: `${progress.pct}%` }} />
            </span>
            <span>
              <b>{progress.pct}%</b> done
            </span>
          </span>
        )}
        {lines.map((line) => (
          <span key={line.text} className={line.alert ? s.alert : s.line}>
            {line.text}
          </span>
        ))}
        {action && (
          <span className={s.action}>
            <Button compact onClick={action.onClick}>
              {action.text}
            </Button>
          </span>
        )}
      </div>
    </div>
  );
}
