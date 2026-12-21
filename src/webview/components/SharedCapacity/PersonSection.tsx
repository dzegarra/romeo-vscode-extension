import { memo, useContext, useRef, useState, type ReactNode } from "react";
import { type Day } from "../../../core/planner/dates.ts";
import { AnimatePresence, motion } from "motion/react-sync";
import { CHILD_GROUP } from "../../motion.tsx";
import { PersonAvatar } from "../Avatar/PersonAvatar.tsx";
import { Button } from "../Button/Button.tsx";
import { DaysOffCalendar } from "../DaysOffCalendar/DaysOffCalendar.tsx";
import { DaysOffPopover } from "../DaysOffCalendar/DaysOffPopover.tsx";
import { rangeText } from "../PlannerAxis/PlannerAxis.tsx";
import { TeamBadge } from "../TeamBadge/TeamBadge.tsx";
import { RenderCount } from "../../pageStore.ts";
import { useCapacityUi } from "../../planner/capacityUiStore.ts";
import { cx } from "../cx.ts";
import {
  calendarMonths,
  orderedDays,
  type OffBand,
  type PersonRow,
  type SharedModel,
} from "./model.ts";
import { type RepeatKey } from "./barGesture.ts";
import s from "./SharedCapacity.module.css";
import { PersonLane } from "./PersonLane.tsx";
import {
  type BarAddress,
  type BarEdits,
  type RepeatAim,
  type WriteState,
  TimeUnit,
  hText,
  type BandDrag,
  type SectionHandlers,
  type PersonView,
} from "./shared.ts";
import type { SharedCapacityProps } from "./SharedCapacity.tsx";
import { PersonDays } from "./PersonDays.tsx";
import { OffBandView, OffEditor } from "./DaysOffBand.tsx";
import { DayCard } from "./DayCard.tsx";

/** A person's team rows fold open and shut (only the height animates). Clipped while moving, never at rest: the exact-hours card hangs out of its row. */
function LaneFold({ reduce, children }: { reduce: boolean; children: ReactNode }) {
  const [moving, setMoving] = useState(false);
  return (
    <motion.div
      variants={CHILD_GROUP}
      initial="enter"
      animate="open"
      exit="exit"
      custom={reduce}
      onAnimationStart={() => setMoving(true)}
      onAnimationComplete={(def) => def === "open" && setMoving(false)}
      // clip, not hidden: a scroll container would break the sticky labels.
      style={moving ? { overflow: "clip" } : undefined}
    >
      {children}
    </motion.div>
  );
}

interface SectionProps {
  person: PersonRow;
  model: SharedModel;
  x: (d: Day) => number;
  dayAt: (el: Element, clientX: number) => Day;
  fit: (left: number, cardW: number) => number;
  h: SectionHandlers;
  readOnly: boolean;
  reduceMotion: boolean;
  bars: BarEdits | undefined;
  repeatKey: RepeatKey;
  writeStates: SharedCapacityProps["writeStates"];
  hasRetry: boolean;
  canLeave: boolean;
  canJoin: boolean;
  /** The day of this person's card, when the pointer is on it. */
  hoverDay: Day | undefined;
  calendarOpen: boolean;
  initialToggled: Day[] | undefined;
  /** The index of this person's selected days-off band. */
  band: number | undefined;
  /** The drag on an end of this person's band. */
  bandDrag: BandDrag | undefined;
  /** Some band's end is being dragged (any person). */
  anyDrag: boolean;
  exact: BarAddress | undefined;
  view: PersonView | undefined;
}

/** The write states of one person's bars and days off: they start with the person's id. */
function sameWrites(
  a: SharedCapacityProps["writeStates"],
  b: SharedCapacityProps["writeStates"],
  personId: string,
): boolean {
  if (a === b) return true;
  const prefix = `${personId}|`;
  const own = (w: SharedCapacityProps["writeStates"]): [string, WriteState][] =>
    Object.entries(w ?? {}).filter(([k]) => k.startsWith(prefix));
  const left = own(a);
  const right = own(b);
  return left.length === right.length && left.every(([k, v]) => b?.[k] === v);
}

const shallowEqual = (a: object, b: object): boolean => {
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => Object.is(x[k], y[k]));
};

/** A person's section: the header with its day bars, and the lane of each team when it is open. */
export const PersonSection = memo(
  function PersonSection({
    person,
    model,
    x,
    dayAt,
    fit,
    h,
    readOnly,
    reduceMotion,
    bars,
    repeatKey,
    writeStates,
    hasRetry,
    canLeave,
    canJoin,
    hoverDay,
    calendarOpen,
    initialToggled,
    band,
    bandDrag,
    anyDrag,
    exact,
    view,
  }: SectionProps) {
    const time = useContext(TimeUnit);
    const u = time.short;
    const target = model.dailyTarget;
    // Each section reads its own fold: opening a person draws that person only (051/FR-019, 056/D2).
    const isOpen = useCapacityUi((st) => person.id in st.openPeople);
    const strip = useRef<HTMLDivElement>(null);
    const hovered =
      hoverDay === undefined ? undefined : person.days.find((b) => b.day === hoverDay);
    const retry = hasRetry ? h.retry : undefined;
    const bandOf = (index: number): OffBand | undefined =>
      person.off.find((o) => o.index === index);
    const editing = band === undefined || anyDrag ? undefined : bandOf(band);
    return (
      <RenderCount id="Cap.Section">
        <div className={cx(s.person, isOpen && s.opened)}>
          <div className={s.row}>
            <RenderCount id="Cap.Person">
              <div className={s.lb}>
                <button /* style-ok: whole-card button */
                  type="button"
                  className={s.who}
                  aria-expanded={isOpen}
                  aria-label={`${person.name}: ${isOpen ? "hide" : "show"} teams`}
                  onClick={() => h.toggle(person.id)}
                >
                  <PersonAvatar person={person.id} name={person.name} size="md" />
                  <span className={s.name}>
                    <span className={s.nameText}>{person.name}</span>
                    <span className={s.meta}>
                      {person.teams.map((t) => (
                        <TeamBadge key={t} name={t} size="sm" />
                      ))}
                      {person.over > 0 && (
                        <small
                          className={s.so}
                          title={`${String(person.over)} days over ${hText(target)} ${u}`}
                        >{`▲ ${String(person.over)}`}</small>
                      )}
                      {person.under > 0 && (
                        <small
                          className={s.su}
                          title={`${String(person.under)} days under ${hText(target)} ${u}`}
                        >{`▽ ${String(person.under)}`}</small>
                      )}
                    </span>
                  </span>
                </button>
                <span className={s.teams}>
                  {/* Locked: no Days off… (051/FR-013) */}
                  {readOnly ? null : (
                    <DaysOffPopover
                      open={calendarOpen}
                      onClose={() => h.setCalendar(undefined)}
                      content={
                        <DaysOffCalendar
                          person={person.name}
                          span={`${rangeText(Math.max(model.from, model.today), model.to)}, all teams`}
                          months={calendarMonths({
                            from: model.from,
                            to: model.to,
                            today: model.today,
                            bands: person.off,
                          })}
                          {...(initialToggled ? { initialToggled } : {})}
                          onSave={(days) => {
                            h.toggleDaysOff(person.id, days);
                            h.setCalendar(undefined);
                          }}
                          onCancel={() => h.setCalendar(undefined)}
                        />
                      }
                    >
                      <Button
                        variant="icon"
                        compact
                        label="Days off…"
                        expanded={calendarOpen}
                        onClick={() => h.setCalendar(calendarOpen ? undefined : person.id)}
                      >
                        <span className={s.beach} aria-hidden="true">
                          🏖️
                        </span>
                      </Button>
                    </DaysOffPopover>
                  )}
                  <Button
                    variant="icon"
                    compact
                    icon={isOpen ? "chevron-down" : "chevron-right"}
                    label={isOpen ? "Hide teams" : "Show teams"}
                    folds={isOpen ? "open" : "closed"}
                    onClick={() => h.toggle(person.id)}
                  />
                </span>
              </div>
            </RenderCount>
            <div
              ref={strip}
              className={s.dy}
              role="group"
              tabIndex={0}
              data-dy
              aria-label={`${person.name}: ${time.long} per day, against ${hText(target)} ${u}`}
              onPointerMove={(e) => h.move(e, person)}
              onPointerLeave={h.leaveStrip}
              onPointerUp={() => h.release(person)}
              onPointerCancel={h.cancelDrag}
              onKeyDown={(e) => h.keys(e, person)}
              onBlur={h.clearHover}
            >
              <i className={s.target} aria-hidden>
                <em>{`${hText(target)} ${u}`}</em>
              </i>
              <PersonDays
                person={person}
                target={target}
                activities={model.activities}
                x={x}
                hoverDay={hovered?.day}
              />
              {person.off.map((o) => (
                <OffBandView
                  key={`${String(o.start)}${o.status ?? ""}`}
                  band={o}
                  personId={person.id}
                  locked={readOnly}
                  {...(writeStates?.[`${person.id}|daysOff`] &&
                  o === (person.off.find((b) => b.warning || b.status) ?? person.off[0])
                    ? { write: writeStates[`${person.id}|daysOff`] as WriteState }
                    : {})}
                  onRetry={retry}
                  x={x}
                  selected={band !== undefined && band === o.index}
                  dragging={anyDrag}
                  onSelect={h.selectBand}
                  onEdge={h.pressEdge}
                />
              ))}
              {bandDrag && (
                <span
                  className={s.selb}
                  style={{
                    left: x(orderedDays(bandDrag.fixed, bandDrag.day).first),
                    width:
                      x(orderedDays(bandDrag.fixed, bandDrag.day).last + 1) -
                      x(orderedDays(bandDrag.fixed, bandDrag.day).first),
                  }}
                >
                  <span className={s.dragLabel}>
                    {(() => {
                      const { first, last } = orderedDays(bandDrag.fixed, bandDrag.day);
                      return h.daysText(first, last);
                    })()}
                  </span>
                </span>
              )}
              <AnimatePresence>
                {editing && band !== undefined && (
                  <OffEditor
                    key={`${String(band)}${editing.from ?? ""}`}
                    person={person}
                    band={editing}
                    left={x(editing.start)}
                    span={x(editing.end) - x(editing.start)}
                    locked={readOnly}
                    onCopy={(range) => {
                      h.copyDaysOff(person.id, range);
                      h.clearBand();
                    }}
                    onCancel={h.clearBand}
                    onSave={(range) => {
                      h.changeDaysOff(person.id, band, range);
                      h.clearBand();
                    }}
                    onRemove={() => {
                      h.removeDaysOff(person.id, band);
                      h.clearBand();
                    }}
                  />
                )}
              </AnimatePresence>
            </div>
            <DayCard
              bar={hovered}
              target={target}
              activities={model.activities}
              strip={strip}
              left={hovered ? x(hovered.day) : 0}
              width={hovered ? x(hovered.day + 1) - x(hovered.day) : 0}
              onClose={h.clearHover}
            />
          </div>
          <AnimatePresence initial={false}>
            {isOpen && (
              <LaneFold key="lanes" reduce={reduceMotion}>
                {person.lanes.map((lane) => (
                  <PersonLane
                    key={lane.teamId}
                    lane={lane}
                    person={person}
                    model={model}
                    x={x}
                    dayAt={dayAt}
                    fit={fit}
                    h={h}
                    readOnly={readOnly}
                    bars={bars}
                    repeatKey={repeatKey}
                    writeStates={writeStates}
                    retry={retry}
                    canLeave={canLeave}
                    canJoin={canJoin}
                    exact={exact}
                    view={view}
                    target={target}
                  />
                ))}
              </LaneFold>
            )}
          </AnimatePresence>
        </div>
      </RenderCount>
    );
  },
  (a, b) => {
    for (const k of Object.keys(a) as (keyof SectionProps)[]) {
      if (k === "writeStates") continue;
      // A section never reads the other people: the model counts as equal when all but `people` is (056/D5).
      if (k === "model") {
        const { people: _a, ...rest } = a.model;
        const { people: _b, ...other } = b.model;
        if (!shallowEqual(rest, other)) return false;
        continue;
      }
      if (!Object.is(a[k], b[k])) return false;
    }
    return sameWrites(a.writeStates, b.writeStates, a.person.id);
  },
);

/** The part of a repeat's view that is on one person's bars: nothing (the same value) for the others. */
export function personViewOf(
  view:
    | {
        aim: RepeatAim;
        marks: ReadonlyMap<string, { kind: "target" } | { kind: "skipped"; reason: string }>;
        text: string;
      }
    | undefined,
  personId: string,
): PersonView | undefined {
  if (!view) return undefined;
  const prefix = `${personId}/`;
  const marks = new Map([...view.marks].filter(([k]) => k.startsWith(prefix)));
  const readout =
    view.aim.bar.personId === personId
      ? { teamId: view.aim.bar.teamId, day: view.aim.day, text: view.text }
      : undefined;
  return marks.size === 0 && !readout ? undefined : { marks, readout };
}
