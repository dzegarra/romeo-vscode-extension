import { cx } from "../cx.ts";
import s from "./SprintStrip.module.css";

export type StripDay = "past" | "today" | "left";

export interface SprintStripProps {
  /** The iteration's own name, never a made-up label. */
  name: string;
  /** One per working day of the sprint's first team, first and last day included. */
  days: StripDay[];
  /** Today and the last day included; 0 once the finish date has passed. */
  daysLeft: number;
  lastDay: boolean;
  /** `daysLeft <= 2`, not ended. */
  urgent: boolean;
  /** Set when the finish date has passed: "Ended · next starts 16 Nov" (`nextStart` already formatted). */
  ended?: { nextStart?: string };
  /** The teams of this sprint. */
  teams: string[];
  /** Followed teams whose current sprint has other dates or none. */
  otherDates: number;
  /** One line per followed team: team, sprint name, dates. */
  tooltip: string[];
  /** 003 still loading: a placeholder of the same height. */
  skeleton?: boolean;
}

/** "5 days left", "1 day left", "Last day", "Ended · next starts 16 Nov", "Ended". */
export function stripStatus(p: Pick<SprintStripProps, "daysLeft" | "lastDay" | "ended">): string {
  if (p.ended) return p.ended.nextStart ? `Ended · next starts ${p.ended.nextStart}` : "Ended";
  if (p.lastDay) return "Last day";
  return p.daysLeft === 1 ? "1 day left" : `${p.daysLeft} days left`;
}

export function SprintStrip(p: SprintStripProps) {
  if (p.skeleton)
    return (
      <div className={cx(s.root, s.skeleton)} aria-busy="true" aria-label="Loading the sprint">
        <div className={s.line}>
          <span className={s.ghostName} />
          <span className={s.ghostStatus} />
        </div>
        <div className={s.days}>
          <span className={s.ghostBar} />
        </div>
      </div>
    );
  const status = stripStatus(p);
  const others = p.otherDates > 0 ? ` · ${p.otherDates} with other dates` : "";
  return (
    <div
      className={cx(s.root, p.urgent && s.urgent, p.ended && s.ended)}
      role="group"
      aria-label={`${p.name}, ${status}`}
      title={p.tooltip.join("\n")}
    >
      <div className={s.line}>
        <span className={s.name}>{p.name}</span>
        <span className={s.status}>{status}</span>
      </div>
      <div className={s.days} aria-hidden="true">
        {p.days.map((d, i) => (
          <span key={i} className={cx(s.day, s[d])} />
        ))}
      </div>
      {p.teams.length > 0 || others ? (
        <div className={s.teams}>
          <span className={s.teamNames}>{p.teams.join(", ")}</span>
          {others ? <span className={s.others}>{others}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
