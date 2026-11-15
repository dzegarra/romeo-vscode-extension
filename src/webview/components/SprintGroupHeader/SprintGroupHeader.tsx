import { Badge } from "../Badge/Badge.tsx";
import { Glyph } from "../icons.tsx";
import { Progress } from "../Progress/Progress.tsx";
import { cx } from "../cx.ts";
import s from "./SprintGroupHeader.module.css";

export interface SprintGroupHeaderProps {
  title: string;
  /** "5 days left" (accent while running), "Ended 13 Nov", "Starts 23 Nov", "No dates". */
  badge?: string;
  badgeTone?: "accent" | "neutral";
  /** Dates and teams: "9–20 Nov · My Agile Project Team, Team C". */
  subtitle?: string;
  /** My cards of the sprint. */
  done?: number;
  inProgress?: number;
  total?: number;
  collapsed?: boolean;
  /** `other`: the "Other items" section. */
  variant?: "sprint" | "other";
  onToggle?: () => void;
}

export function SprintGroupHeader(p: SprintGroupHeaderProps) {
  const chevron = (
    <Glyph name={p.collapsed ? "chevron-right" : "chevron-down"} size={14} className={s.chev} />
  );
  if (p.variant === "other")
    return (
      <div className={cx(s.root, s.other)} data-toggle="" onClick={p.onToggle}>
        <div className={s.line}>
          {chevron}
          <span className={s.name}>{p.title}</span>
          {p.total === undefined ? null : <Badge tone="count">{p.total}</Badge>}
        </div>
        {p.subtitle ? (
          <div className={s.sub}>
            <span>{p.subtitle}</span>
          </div>
        ) : null}
      </div>
    );
  const total = p.total ?? 0;
  return (
    <div className={s.root} data-toggle="" onClick={p.onToggle}>
      <div className={s.line}>
        {chevron}
        <span className={s.name}>{p.title}</span>
        {p.badge ? (
          <Badge
            tone={p.badgeTone === "accent" ? "accent" : "neutral"}
            icon={p.badgeTone === "accent" ? undefined : "calendar"}
          >
            {p.badge}
          </Badge>
        ) : null}
      </div>
      {total > 0 ? (
        <div className={s.bar}>
          <Progress done={p.done ?? 0} inProgress={p.inProgress ?? 0} total={total} />
          <span className={s.count}>
            {p.done ?? 0}/{total}
          </span>
        </div>
      ) : null}
      {p.subtitle ? (
        <div className={s.sub}>
          <Glyph name="users" size={12} />
          <span>{p.subtitle}</span>
        </div>
      ) : null}
    </div>
  );
}
