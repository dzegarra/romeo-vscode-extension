import { createContext } from "react";
import type { Day } from "../../../core/planner/dates.ts";
import { unitsOf, type CapacityUnits } from "../../../core/planner/people/units.ts";
import { activityColor } from "./activityColor.ts";
import type { ActivityInfo } from "./model.ts";

/** The header's height scale: 1.5 x the daily target is this many pixels (FR-002); the row is 60 px. */
export const H_CAP = 42;
export const PX_PER_WEEK = 80;
/** For the page's scroll to today (051/FR-008). */
export const SHARED_PX_PER_WEEK = PX_PER_WEEK;
export const DAY_W = PX_PER_WEEK / 7;
/** The width of one character of a segment's label (10.5 px mono) and the segment's padding. */
export const CHAR_W = 6.3;
export const PAD_W = 6;
/** A boundary handle needs this much of a segment on each side. */
export const HANDLE_MIN = 8;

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

/** The day under `clientX` in a lane or header (it starts at the board's first day). */
export const dayInLane = (lane: Element, clientX: number, from: Day): Day =>
  Math.floor(from + ((clientX - lane.getBoundingClientRect().left) * 7) / PX_PER_WEEK);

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

/** The day card's distance from the day it describes (--space-2). */
export const CARD_GAP = 8;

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
