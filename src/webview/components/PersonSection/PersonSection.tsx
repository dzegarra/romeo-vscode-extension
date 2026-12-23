import { AnimatePresence, motion } from "motion/react-sync";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import type { TimeScale } from "../../../core/board/timeScale.ts";
import { spanDays } from "../../../core/timeline/boardRows.ts";
import type { DayOffSpan, PersonSection as PersonModel } from "../../../core/timeline/types.ts";
import { FOLD, TRANSITION } from "../../motion.tsx";
import { Avatar, hueOf } from "../Avatar/Avatar.tsx";
import { cx } from "../cx.ts";
import { Glyph } from "../icons.tsx";
import { NowLine } from "../BoardAxis/NowLine.tsx";
import { BoardGrid } from "../BoardGrid/BoardGrid.tsx";
import { daySpan } from "../dayGrid.ts";
import s from "./PersonSection.module.css";

export interface PersonSectionProps {
  person: Pick<
    PersonModel,
    "id" | "name" | "personKey" | "you" | "folded" | "summary" | "loading" | "teams"
  >;
  /** What the person has, in the label column: "3 open · 2 done". Left out while their work loads. */
  count?: string;
  /** Nothing to draw in their sections: says "No work item in these iterations" (never while loading). */
  empty?: boolean;
  onFold?: (id: string) => void;
  /** The days they are off (015 US4): "OFF" in the header and the stripes over their rows. */
  off?: readonly DayOffSpan[];
  /**
   * The axis' runs of weekends and whole-team days off, as `[from, to)` in days (`dayOffRuns`):
   * the header lane draws the same band as the axis, under the stripes, OFF and summary.
   */
  bandRuns?: readonly (readonly [number, number])[];
  /** The board's scale (its days are the axis days, index for index): the stripes over their rows are drawn on it. */
  scale?: TimeScale;
  /** Where now is, in px from the left of the days (`scale.x(now)`): the header lane draws its own line (the sprint-wide one is under the header). */
  nowX?: number;
  /** The person's sections and rows; they sit under the rail. */
  children?: ReactNode;
}

/** The parts of a summary that are the user's move: drawn amber, the rest muted. */
export function isYourMove(part: string): boolean {
  return (
    /^\d+ needs? you$/.test(part) || part.startsWith("your #") || /\breviews? for you$/.test(part)
  );
}

/** The colour of a person's rail: their avatar's, the accent for the user. */
export function railColour(person: Pick<PersonModel, "name" | "you">): CSSProperties {
  return person.you
    ? ({ ["--pc" as string]: "var(--accent)" } as CSSProperties)
    : ({
        ["--h" as string]: hueOf(person.name),
        ["--pc" as string]: "hsl(var(--h) 55% 45%)",
      } as CSSProperties);
}

function Skeleton() {
  return (
    <div className={s.skRow} aria-hidden="true">
      <div className={s.skLabel}>
        <span className={s.skPills}>
          <span className={s.skPill} />
          <span className={cx(s.skPill, s.skShort)} />
        </span>
        <span className={s.skLine} style={{ width: "62%" }} />
      </div>
      <div className={s.skLane}>
        <span className={s.skBar} style={{ left: "3%", width: "22%" }} />
        <span className={s.skBar} style={{ left: "28%", width: "30%" }} />
        <span className={s.skBar} style={{ left: "62%", width: "18%" }} />
      </div>
    </div>
  );
}

/**
 * One person's section of the Whole team timeline (015 US2): a header band (chevron, avatar,
 * name, what they have; the summary in the lane), and their rows indented under a rail in their
 * avatar colour. The user's is "You". The header folds the section.
 */
export function PersonSection({
  person,
  count,
  empty,
  onFold,
  off = [],
  bandRuns = [],
  scale,
  nowX,
  children,
}: PersonSectionProps) {
  const { id, name, personKey, you, folded, summary, loading, teams } = person;
  const open = !folded;
  const toggle = () => onFold?.(id);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") toggle();
    else if (e.key === "ArrowRight" && folded) toggle();
    else if (e.key === "ArrowLeft" && open) toggle();
    else return;
    e.preventDefault();
  };
  const parts = summary === "" ? [] : summary.split(" · ");
  const teamNames = teams && teams.length > 0 ? teams.join(", ") : "";
  return (
    <section className={s.root} style={railColour(person)} aria-label={name} data-person={id}>
      <div
        className={cx(s.head, off.length > 0 && s.hasOff)}
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={toggle}
        onKeyDown={onKey}
      >
        <div className={s.lab}>
          <motion.span
            className={s.chev}
            aria-hidden="true"
            initial={false}
            animate={{ rotate: open ? 90 : 0 }}
            transition={TRANSITION}
          >
            <Glyph name="chevron-right" size={14} />
          </motion.span>
          <Avatar name={you ? "You" : name} person={you ? undefined : personKey} size="md" />
          <span className={s.name} title={name}>
            {name}
          </span>
          {loading || !count ? null : <span className={s.count}>{count}</span>}
        </div>
        <div className={s.lane}>
          {bandRuns.map(([from, to]) => (
            <span
              key={`band${String(from)}`}
              className={s.dayBand}
              style={daySpan(from, to)}
              aria-hidden="true"
              data-day-band=""
            />
          ))}
          {nowX === undefined ? null : <NowLine x={nowX} />}
          {off.map((sp) => (
            <span key={sp.from} className={s.off} style={daySpan(sp.from, sp.to)}>
              <span className={s.offMark} title={sp.title} aria-label={sp.title}>
                OFF
              </span>
            </span>
          ))}
          {loading ? (
            <span className={s.text} aria-hidden="true">
              <span className={s.sum}>
                <span className={s.skSum} />
              </span>
            </span>
          ) : parts.length > 0 || teamNames !== "" ? (
            <span className={s.text}>
              {parts.length > 0 ? (
                <span className={s.sum} title={summary}>
                  {parts.map((p, i) => (
                    <span key={p} className={cx(s.part, isYourMove(p) && s.move)}>
                      {i > 0 ? " · " : null}
                      {p}
                    </span>
                  ))}
                </span>
              ) : null}
              {teamNames !== "" ? (
                <span className={s.teams} title={teamNames} data-teams="">
                  {teamNames}
                </span>
              ) : null}
            </span>
          ) : null}
        </div>
      </div>
      <AnimatePresence presenceAffectsLayout={false} initial={false}>
        {open ? (
          <motion.div
            key="rows"
            className={s.rows}
            {...FOLD}
            // clip, not hidden: a scroll container would break the sticky labels.
            style={{ overflow: "clip", overflowClipMargin: 4 }}
          >
            <div className={s.railTrack} aria-hidden="true">
              <div className={s.rail} />
            </div>
            {loading || !scale || off.length === 0 ? null : (
              <div className={s.offGrid} data-days-off-layer="">
                <BoardGrid
                  scale={scale}
                  personDaysOff={off.map((sp) => ({
                    top: 0,
                    ...spanDays(scale, sp.from, sp.to),
                    title: sp.title,
                  }))}
                />
              </div>
            )}
            {loading ? <Skeleton /> : null}
            {empty && !loading ? (
              <div className={s.empty}>
                <div className={s.emptyLabel}>No work item in these iterations</div>
                <div className={s.emptyLane} />
              </div>
            ) : null}
            {children}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
