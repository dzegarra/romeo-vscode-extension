// Gestures on a team sprint's bar (045/FR-006, FR-007): the wheel as a state machine and a drag's pixels as steps.
// Pure; the component keeps the state in a ref and the screen applies the steps (core/planner/people/memberEdits).
import { STEP } from "../../../core/planner/people/memberEdits.ts";

/** The wheel pauses this long (ms) and the next event starts a new gesture. */
export const GESTURE_PAUSE = 400;
/** Pixel deltas add up to this much for one notch (a mouse notch is 100 px, or 3 lines). */
const NOTCH = 80;
const UNIT = [1, 33, 400];

export interface WheelState {
  /** Who the gesture belongs to: it edits (the activity it started on) or scrolls (it started elsewhere). */
  owner: "edit" | "scroll" | undefined;
  /** The time of the last event, ms. */
  at: number;
  /** Pixels added up towards the next notch. */
  sum: number;
}

export const NO_WHEEL: WheelState = { owner: undefined, at: Number.NEGATIVE_INFINITY, sum: 0 };

export interface WheelInput {
  at: number;
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  shift: boolean;
  ctrl: boolean;
  /** The pointer is over an activity of a bar the user may write. */
  onActivity: boolean;
}

export interface WheelOutcome {
  state: WheelState;
  /** `edit`: change the activity by `notches`; `scroll`: leave the event to the page. */
  action: "edit" | "scroll";
  /** The event starts a new gesture (the first, or after a pause). */
  fresh: boolean;
  /** Whole notches: positive raises the hours (wheel up). */
  notches: number;
}

/** A pinch on a trackpad arrives as Ctrl + wheel with fractional deltas; it never edits. */
export const isPinch = (e: { ctrl: boolean; deltaY: number }): boolean =>
  e.ctrl && !Number.isInteger(e.deltaY);

/**
 * One wheel event (FR-007): a gesture edits only when it starts on an activity and is a vertical move without
 * Shift or Ctrl; a gesture that started anywhere else keeps scrolling until the wheel pauses for 0.4 s. A wheel
 * up raises the hours by a step per notch.
 */
export function wheelEvent(state: WheelState, input: WheelInput): WheelOutcome {
  const fresh = input.at - state.at > GESTURE_PAUSE || state.owner === undefined;
  const vertical = Math.abs(input.deltaY) > Math.abs(input.deltaX) && !input.shift && !input.ctrl;
  const owner = fresh ? (input.onActivity && vertical ? "edit" : "scroll") : state.owner;
  const base = { owner, at: input.at, sum: fresh ? 0 : state.sum };
  if (owner !== "edit" || !input.onActivity || !vertical)
    return { state: { ...base, sum: 0 }, action: "scroll", fresh, notches: 0 };
  const sum = base.sum + input.deltaY * (UNIT[input.deltaMode] ?? 1);
  if (Math.abs(sum) < NOTCH) return { state: { ...base, sum }, action: "edit", fresh, notches: 0 };
  return { state: { ...base, sum: 0 }, action: "edit", fresh, notches: sum < 0 ? 1 : -1 };
}

/** The steps a pointer has moved a boundary, `dx` pixels at `pxPerHour` (FR-006). */
export const stepsFromPx = (dx: number, pxPerHour: number): number =>
  pxPerHour > 0 ? Math.round(dx / (pxPerHour * STEP)) || 0 : 0;
