import type { ReactNode } from "react";
import type { UnitSteps } from "../../../core/planner/people/breakdown.ts";
import type { CapacityUnits } from "../../../core/planner/people/units.ts";
import { cx } from "../cx.ts";
import { LoadMeter, unitSuffix, type LoadMeterModel } from "../LoadMeter/LoadMeter.tsx";
import s from "./CapacityBreakdownCard.module.css";

/** The steps every variant of the card shares: a row of the sum, a titled section, the meter, units and work. */
export const round1 = (n: number): string => String(Math.round(n * 10) / 10);
/** Hours and estimate "units": the output before the capacity units (048) were settable. */
export const DEFAULT_UNITS: CapacityUnits = {
  time: { short: "h", long: "hours", step: 0.5 },
  estimate: { short: "units", plural: "units" },
  dailyTarget: 8,
};
/** A time amount in the project's unit: "12 h" or "3.5 d". */
export const hours = (n: number, units: CapacityUnits = DEFAULT_UNITS): string =>
  `${round1(n)} ${units.time.short}`;
/** An estimate amount: "2.5 pts". */
export const estimate = (n: number, units: CapacityUnits = DEFAULT_UNITS): string =>
  `${round1(n)} ${units.estimate.short}`;
export const HATCH = "var(--card-hatch)";
export const NOT_STARTED = "color-mix(in oklab, var(--bg), var(--fg) 45%)";

/** One step of the sum: operator, label (with a swatch and a note) and result; `result` sits under a hairline. */
export function Row(props: {
  op?: string;
  swatch?: string;
  note?: string;
  result?: boolean;
  over?: boolean;
  value: ReactNode;
  children: ReactNode;
  tag?: string;
}) {
  const { op, swatch, note, result, over, value, children, tag } = props;
  return (
    <p className={cx(s.row, result && s.result, over && s.over)}>
      <i>{op}</i>
      <span>
        {swatch !== undefined && <span className={s.swatch} style={{ background: swatch }} />}
        {children}
        {note !== undefined && <em>{note}</em>}
        {tag !== undefined && <u className={s.tag}>{tag}</u>}
      </span>
      <b>{value}</b>
    </p>
  );
}

export function Section(props: {
  title: string;
  children: ReactNode;
  note?: ReactNode;
  /** Two result columns (an activity bar's people). */
  wide?: boolean;
}) {
  return (
    <div className={s.section}>
      <div className={s.label}>{props.title}</div>
      <div className={cx(s.lines, props.wide && s.wide)}>{props.children}</div>
      {props.note !== undefined && <p className={s.note}>{props.note}</p>}
    </div>
  );
}

/** The card's meter: the one the planner draws. Without capacity the number is bare (it would read "14/0h"). */
export function MeterBlock(props: { meter: LoadMeterModel; noCapacity: boolean }) {
  const { meter, noCapacity } = props;
  const { capacityKey: _key, ...model } = meter;
  const planned = meter.planned + (meter.done ?? 0);
  return (
    <div className={s.meter}>
      <LoadMeter model={{ ...model, hideNumbers: noCapacity }} size="thick" />
      {noCapacity && (
        <span className={s.bareNumber}>
          {round1(planned)}
          {unitSuffix(meter.unit ?? "")}
        </span>
      )}
    </div>
  );
}

/** The steps of the conversion to units, with the exact value beside the rounded one. */
export function UnitsSection(props: {
  units: UnitSteps;
  hours: number;
  who: "Your" | "Their";
  team: string;
  velocitySprints?: number;
  labels?: CapacityUnits;
}) {
  const { units: u, who, team, velocitySprints } = props;
  const labels = props.labels ?? DEFAULT_UNITS;
  const long = labels.time.long;
  const plural = labels.estimate.plural;
  if (u.kind === "none") {
    return (
      <Section title="Units">
        <p className={s.message}>
          {u.reason === "noVelocity"
            ? `No ${plural}: ${team} has no velocity yet.`
            : `No ${plural}: no team ${long} in this sprint.`}
        </p>
      </Section>
    );
  }
  const exact = u.exact !== u.value ? { note: String(Math.round(u.exact * 100) / 100) } : {};
  if (u.kind === "velocity") {
    return (
      <Section title="Units · velocity share">
        <Row
          value={estimate(u.velocity, labels)}
          {...(velocitySprints ? { note: `last ${String(velocitySprints)} sprints` } : {})}
        >
          Team velocity
        </Row>
        <Row op="×" value={hours(props.hours, labels)}>
          {who} {long}
        </Row>
        <Row op="÷" value={hours(u.teamHours, labels)}>
          Team {long}
        </Row>
        <Row op="=" result value={`${round1(u.value)} ${plural}`} {...exact}>
          Capacity
        </Row>
      </Section>
    );
  }
  return (
    <Section title="Units · fixed ratio">
      <Row value={hours(props.hours, labels)}>
        {who} {long}
      </Row>
      {/* With days a working day is 1 (048/FR-003): no hours-per-day step, the days are the amount. */}
      {labels.time.short === "h" && (
        <>
          <Row op="÷" value={hours(u.hoursPerDay, labels)}>
            Hours in a working day
          </Row>
          <Row op="=" value={`${round1(u.days)} d`}>
            Days of work
          </Row>
        </>
      )}
      <Row op="×" value={estimate(u.unitsPerDay, labels)}>
        {plural.charAt(0).toUpperCase() + plural.slice(1)} per full day
      </Row>
      <Row op="×" value={`${round1(u.percent)} %`}>
        Day on planned work
      </Row>
      <Row op="=" result value={`${round1(u.value)} ${plural}`} {...exact}>
        Capacity
      </Row>
    </Section>
  );
}

/** Done, in progress, not started (and not estimated) against the meter's capacity. */
export function WorkSection(props: {
  work: { done: number; inProgress: number; notStarted: number; notEstimated: number };
  meter: LoadMeterModel;
  taskHours: boolean;
  /** The meter has a capacity to read against (not past, not "not entered"). */
  hasCapacity: boolean;
  past?: boolean;
  /** Say "N left" under the capacity (a person), not for an activity bar. */
  showLeft?: boolean;
  /** Over in these activities (a person under the per-activity rule). */
  overIn?: readonly string[];
  labels?: CapacityUnits;
}) {
  const { work, meter, taskHours, hasCapacity, past, showLeft, overIn = [] } = props;
  const labels = props.labels ?? DEFAULT_UNITS;
  const unit = ` ${taskHours ? labels.time.short : labels.estimate.short}`;
  const total = ` ${taskHours ? labels.time.short : labels.estimate.plural}`;
  const open = work.inProgress + work.notStarted;
  const planned = work.done + open;
  const capacity = meter.capacity;
  const overTotal = hasCapacity && meter.neverOver !== true && open > capacity;
  const over = overTotal || overIn.length > 0;
  const left = hasCapacity ? capacity - planned : 0;
  const names = overIn.map((a) => a || "Unassigned").join(", ");
  let value = "";
  if (overTotal) value = `${round1(open - capacity)}${unit} over`;
  else if (overIn.length > 0) value = `over in ${names}`;
  else if (showLeft && left > 0) value = `${round1(left)}${unit} left`;
  return (
    <Section title="Work">
      {work.done > 0 && (
        <Row swatch="var(--success)" value={`${round1(work.done)}${unit}`}>
          Done
        </Row>
      )}
      {work.inProgress > 0 && (
        <Row swatch="var(--link)" value={`${round1(work.inProgress)}${unit}`}>
          In progress
        </Row>
      )}
      {(work.notStarted > 0 || planned === 0) && (
        <Row swatch={NOT_STARTED} value={`${round1(work.notStarted)}${unit}`}>
          Not started
        </Row>
      )}
      {work.notEstimated > 0 && <Row value={String(work.notEstimated)}>Not estimated</Row>}
      {hasCapacity ? (
        <Row result over={over} value={value}>
          {round1(planned)} of {round1(capacity)}
          {total}
        </Row>
      ) : (
        <Row result value="">
          {`${round1(planned)}${total}${past ? "" : " planned"}`}
        </Row>
      )}
    </Section>
  );
}

/** The people columns of an activity card: the one the bar counts is bright, the other muted. */
export const cxBright = (bright: boolean): string => (bright ? (s.bright ?? "") : (s.dim ?? ""));
