import { Badge } from "../Badge/Badge.tsx";
import { Glyph } from "../icons.tsx";
import { Progress } from "../Progress/Progress.tsx";
import { Hint } from "../Tooltip/Hint.tsx";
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
  /**
   * The whole sprint's items by state category, every assignee (019 FR-014). The bar is on its
   * scale with the user's share solid in front, and the count is the sprint's. Absent (not read,
   * or refused): the user's bar alone.
   */
  sprint?: { done: number; inProgress: number; total: number };
  /** The sprint's cards are loading: the header shows no bar and no count yet. */
  loading?: boolean;
  /** Draws the progress tooltip open (stories). */
  tooltipOpen?: boolean;
  collapsed?: boolean;
  /** `other`: the "Other items" section. */
  variant?: "sprint" | "other";
  onToggle?: () => void;
}

type Counts = { done: number; inProgress: number; total: number };
const notStarted = (c: Counts) => Math.max(0, c.total - c.done - c.inProgress);
const sentence = (who: string, c: Counts) =>
  `${who}: ${c.done} done, ${c.inProgress} in progress, ${notStarted(c)} not started, ${c.total} cards.`;

/** The progress tooltip: a grid of the counts (tasks are not counted), one sentence for screen readers. */
function SprintTip({ mine, whole }: { mine: Counts; whole: Counts | undefined }) {
  const cols = whole ? [mine, whole] : [mine];
  const rows: [string, string, (c: Counts) => number][] = [
    ["done", "Done", (c) => c.done],
    ["doing", "In progress", (c) => c.inProgress],
    ["todo", "Not started", notStarted],
  ];
  return (
    <>
      <span className={s.srOnly}>
        {sentence("Yours", mine)}
        {whole ? ` ${sentence("Sprint", whole)}` : ""}
      </span>
      <div aria-hidden="true">
        <div className={s.tip} data-cols={cols.length} data-solo={whole ? undefined : ""}>
          <span />
          <b className={s.num}>Yours</b>
          {whole ? <b className={s.num}>Sprint</b> : null}
          {rows.map(([k, label, f]) => (
            <Row key={k} k={k} label={label} vals={cols.map(f)} />
          ))}
          <Row k="total" label="Total cards" vals={cols.map((c) => c.total)} total />
        </div>
        <div className={s.note}>Tasks are not counted.</div>
      </div>
    </>
  );
}
function Row(p: { k: string; label: string; vals: number[]; total?: boolean }) {
  return (
    <>
      <span className={cx(s.label, p.total && s.totalRow)}>
        {p.total ? null : <i className={s.swatch} data-k={p.k} />}
        {p.label}
      </span>
      {p.vals.map((v, i) => (
        <span key={i} className={cx(s.num, p.total && s.totalRow, p.total && s.totalNum)}>
          {v}
        </span>
      ))}
    </>
  );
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
  const mine = { done: p.done ?? 0, inProgress: p.inProgress ?? 0, total: p.total ?? 0 };
  const whole = p.sprint && p.sprint.total > 0 ? p.sprint : undefined;
  const shown = whole ?? mine;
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
      {shown.total > 0 && !p.loading ? (
        <Hint
          {...(p.tooltipOpen ? { open: true } : {})}
          text={<SprintTip mine={mine} whole={whole} />}
        >
          <div className={s.bar}>
            <Progress
              done={mine.done}
              inProgress={mine.inProgress}
              total={shown.total}
              {...(whole
                ? { scope: whole, label: `Sprint ${whole.done} of ${whole.total} done` }
                : {})}
            />
            <span className={s.count}>
              {shown.done}/{shown.total}
            </span>
          </div>
        </Hint>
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
