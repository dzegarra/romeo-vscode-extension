import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { DURATION, EASE } from "../../motion.tsx";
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
  /** No longer drawn (031 FR-004); kept until the host and the SprintGroup stories stop sending it. */
  subtitle?: string;
  /** The teams of the sprint (031): the first one gives the lane colour. */
  teams?: { name: string; colour: number; override?: string }[];
  /** Where the sprint stands (031): the lane edge is full when running. */
  status?: "running" | "upcoming" | "ended" | "noDates";
  /** "11–24 Nov": the hover face of the badge (031). */
  dates?: string;
  /** "Mon 11 Nov – Fri 24 Nov 2026": the badge tooltip (031). */
  datesFull?: string;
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

/** The tooltip of the lane's edge and name (031 FR-002): every team of the sprint. */
export function teamsTip(teams: { name: string }[]): string {
  return teams.length === 1
    ? `Team: ${teams[0]!.name}`
    : `Teams: ${teams.map((x) => x.name).join(", ")}`;
}

const FADE = { duration: DURATION.fast, ease: EASE } as const;
const FACE = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: FADE,
} as const;

export function SprintGroupHeader(p: SprintGroupHeaderProps) {
  const [hover, setHover] = useState(false);
  const fold = (
    <span className={s.fold} aria-hidden="true">
      <Glyph name={p.collapsed ? "chevron-right" : "chevron-down"} size={14} />
    </span>
  );
  if (p.variant === "other")
    return (
      <div className={cx(s.root, s.other)} data-toggle="" onClick={p.onToggle}>
        <div className={s.line}>
          {fold}
          <span className={s.name}>{p.title}</span>
          {p.total === undefined ? null : <Badge tone="count">{p.total}</Badge>}
        </div>
      </div>
    );
  const mine = { done: p.done ?? 0, inProgress: p.inProgress ?? 0, total: p.total ?? 0 };
  const whole = p.sprint && p.sprint.total > 0 ? p.sprint : undefined;
  // Hover swap (031 FR-006): the sprint's bar and count; the dates replace the badge when known.
  const swapBar = hover && whole !== undefined;
  const shown = swapBar ? whole : mine;
  const showDates = hover && p.dates !== undefined && p.badge !== undefined;
  const hasBar = (swapBar ? whole.total : mine.total) > 0 || (whole?.total ?? 0) > 0;
  const count = `${shown.done}/${shown.total}`;
  const badge = p.badge ? (
    <Hint text={p.datesFull ?? p.badge}>
      <span className={s.badge}>
        <Badge
          tone={p.badgeTone === "accent" ? "accent" : "neutral"}
          icon={p.badgeTone === "accent" ? undefined : "calendar"}
        >
          {p.badge}
        </Badge>
      </span>
    </Hint>
  ) : null;
  return (
    <div
      className={s.root}
      data-toggle=""
      {...(hover ? { "data-hover": "" } : {})}
      onClick={p.onToggle}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      <div className={s.line}>
        {fold}
        {p.teams && p.teams.length > 0 ? (
          <Hint text={teamsTip(p.teams)}>
            <span className={s.name}>{p.title}</span>
          </Hint>
        ) : (
          <span className={s.name}>{p.title}</span>
        )}
        {hasBar && !p.loading ? <span className={s.inline}>{count}</span> : null}
        <span className={s.slot}>
          <AnimatePresence mode="popLayout" initial={false}>
            {showDates ? (
              <motion.span key="dates" className={s.face} {...FACE}>
                <Badge tone="neutral" icon="calendar">
                  {p.dates}
                </Badge>
              </motion.span>
            ) : (
              <motion.span key="badge" className={s.face} {...FACE}>
                {badge}
              </motion.span>
            )}
          </AnimatePresence>
        </span>
      </div>
      <div className={s.line2}>
        {hasBar && !p.loading ? (
          <Hint
            {...(p.tooltipOpen ? { open: true } : {})}
            text={<SprintTip mine={mine} whole={whole} />}
          >
            <div className={s.bar}>
              <Progress
                done={mine.done}
                inProgress={mine.inProgress}
                total={shown.total}
                {...(swapBar
                  ? { scope: whole, label: `Sprint ${whole.done} of ${whole.total} done` }
                  : {})}
              />
              <span className={s.count}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={count} className={s.face} {...FACE}>
                    {count}
                  </motion.span>
                </AnimatePresence>
              </span>
            </div>
          </Hint>
        ) : p.loading ? (
          <div className={s.track} role="progressbar" aria-label="Loading" />
        ) : null}
      </div>
    </div>
  );
}
