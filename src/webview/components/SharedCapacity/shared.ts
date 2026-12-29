import { createContext, type KeyboardEvent, type PointerEvent } from "react";
import type { JoinEdit, LeaveEdit } from "../../../core/planner/people/participation.ts";
import type { Hours } from "../../../core/planner/people/memberEdits.ts";
import type { SprintCellSprint } from "../../../core/board/sprintRows.ts";
import type { TimeScale } from "../../../core/board/timeScale.ts";
import type { Day } from "../../../core/planner/dates.ts";
import { unitsOf, type CapacityUnits } from "../../../core/planner/people/units.ts";
import { activityColor } from "./activityColor.ts";
import type { ActivityInfo, OffBand, PersonRow } from "./model.ts";

/** The header's height scale, per density: 1.5 x the daily target is this many pixels (FR-002); the row is 60 px, compact 36. */
export const H_CAP = { normal: 42, compact: 25 } as const;
/** The height of a person's day bars row. */
export const PERSON_ROW_H = {
  normal: "calc(var(--space-6) * 2 + var(--space-3))",
  compact: "calc(var(--space-6) + var(--space-3))",
} as const;
/** The width of one character of a segment's label (caption, 11 px sans) and the segment's padding. */
export const CHAR_W = 6.3;
export const PAD_W = 6;
/** A boundary handle needs this much of a segment on each side. */
export const HANDLE_MIN = 8;

/** What the grid behind a lane needs (058): the scale of the days, and the sprints of the lane's team. */
export interface LaneGrid {
  scale: TimeScale;
  sprintsOf: (team: string) => readonly SprintCellSprint[];
}

/** A team sprint of a person: the address of a bar. */
export interface BarAddress {
  personId: string;
  teamId: string;
  sprintId: string;
}

/** The other team sprints of a person that take a repeated step, and those skipped with why (FR-009). */
export interface RepeatPreview {
  targets: BarAddress[];
  skipped: { bar: BarAddress; reason: string }[];
}

/**
 * The edits of a bar (FR-006–FR-009); each recomputes that person's sprints only. With `day`, the same step also
 * goes to the person's other team sprints that cover that day (the repeat modifier is held).
 */
export interface BarEdits {
  /** An activity changes by `notches` steps (0.5 h, 0.1 d) (wheel, ↑/↓); at 0 it leaves the sprint. */
  step: (bar: BarAddress, activity: string, notches: number, day?: Day) => void;
  /** The activity leaves the sprint (Delete). */
  remove: (bar: BarAddress, activity: string) => void;
  /** Moves `steps` from `right` to `left` keeping the total, stopped at one step; returns the steps taken. */
  drag: (bar: BarAddress, left: string, right: string, steps: number, day?: Day) => number;
  /** The exact-hours card's Save: the whole list of the sprint (FR-008). */
  set?: (bar: BarAddress, hours: Record<string, number>) => void;
  /** The pointer left the bar or the focus left it: its pending edit (and a repeat's, on the person's other sprints) is written now. */
  flush?: (bar: BarAddress) => void;
  /** The sprints a repeat of `activities` (one for a step, two for a drag) on `day` would reach (FR-009). */
  preview?: (bar: BarAddress, activities: string[], day: Day) => RepeatPreview;
}

/** What the pointer is over while a repeat could apply: the origin, the activities and the day. */
export interface RepeatAim {
  bar: BarAddress;
  activities: string[];
  day: Day;
  /** The last step's direction (the readout says + or −). */
  sign?: 1 | -1;
  /** A drag is on: the aim stays. */
  frozen?: boolean;
}

/** The day under `clientX` in a lane or header (it starts at the board's first day), at `pxPerDay` (the zoom). */
export const dayInLane = (lane: Element, clientX: number, from: Day, pxPerDay: number): Day =>
  Math.floor(from + (clientX - lane.getBoundingClientRect().left) / pxPerDay);

export const barKey = (b: BarAddress): string => `${b.personId}/${b.teamId}/${b.sprintId}`;

/** The state of a write that is not done: a quiet mark, an error with its reason, or the value changed meanwhile. */
export interface WriteState {
  state: "writing" | "notSaved" | "conflict";
  message?: string;
}

/** What a disabled control says while the plan is locked (051/FR-013). */
export const LOCKED_TEXT = "Click Edit plan to change capacity";

/** The key of a bar's write state, as the page keeps it (`writeKey`). */
export const writeKeyOf = (b: BarAddress): string => `${b.personId}|${b.teamId}|${b.sprintId}`;

export interface DaysOffRange {
  start: string;
  end: string;
}

/** The project's time unit (048): "h" or "d", and the step of a gesture; the default is hours. */
export const TimeUnit = createContext<CapacityUnits["time"]>(unitsOf(undefined).time);

export const hText = (h: number): string => String(Math.round(h * 10) / 10);

/** The activity of a key: its label and colour (grey for none). */
export function infoOf(
  activities: readonly ActivityInfo[],
  key: string,
): { label: string; colour: string } {
  const a = activities.find((x) => x.key === key);
  return { label: a?.label ?? (key === "" ? "Unassigned" : key), colour: activityColor(a?.colour) };
}

export const round1 = (v: number): number => Math.round(v * 10) / 10;

/** A band of days off drawn on a person's header, and an end dragged (kept from T023). */
export interface BandSel {
  personId: string;
  index: number;
}

export interface BandDrag {
  personId: string;
  index: number;
  fixed: Day;
  day: Day;
  /** The band's own first and last day: a release with no change writes nothing. */
  was: readonly [Day, Day];
}

/** What a person's section calls: one object for the whole board, made once, so the sections keep their props (056/D2). */
export interface SectionHandlers {
  toggle: (id: string) => void;
  setCalendar: (id: string | undefined) => void;
  move: (e: PointerEvent<HTMLElement>, person: PersonRow) => void;
  leaveStrip: () => void;
  release: (person: PersonRow) => void;
  cancelDrag: () => void;
  keys: (e: KeyboardEvent<HTMLElement>, person: PersonRow) => void;
  clearHover: () => void;
  selectBand: (personId: string, index: number | undefined) => void;
  clearBand: () => void;
  pressEdge: (
    e: PointerEvent<HTMLElement>,
    personId: string,
    band: OffBand,
    start: boolean,
  ) => void;
  setExact: (bar: BarAddress | undefined) => void;
  setAim: (aim: RepeatAim | undefined) => void;
  toggleDaysOff: (personId: string, days: string[]) => void;
  changeDaysOff: (personId: string, index: number, range: DaysOffRange) => void;
  copyDaysOff: (personId: string, range: DaysOffRange) => void;
  removeDaysOff: (personId: string, index: number) => void;
  leaveTeam: (edit: LeaveEdit) => void;
  join: (edit: JoinEdit, hours?: Hours) => void;
  retry: () => void;
  daysText: (a: Day, b: Day) => string;
}

/** What a repeat shows on one person's bars: the marks of its sprints, and the readout on the lane of the aim. */
export interface PersonView {
  marks: ReadonlyMap<string, { kind: "target" } | { kind: "skipped"; reason: string }>;
  readout: { teamId: string; day: Day; text: string } | undefined;
}
