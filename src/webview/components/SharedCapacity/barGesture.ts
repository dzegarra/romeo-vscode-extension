// Gestures on a team sprint's bar (045/FR-006, FR-007): the wheel as a state machine and a drag's pixels as steps.
// Pure; the component keeps the state in a ref and the screen applies the steps (core/planner/people/memberEdits).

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

/** The key that repeats a step on the same day of the person's other team sprints. */
export type RepeatKey = "ctrl" | "alt" | "shift";

export interface WheelInput {
  at: number;
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  shift: boolean;
  ctrl: boolean;
  /** Alt is down (the repeat modifier may be Alt). */
  alt?: boolean;
  /** The setting `planner.repeatModifier` (FR-021): that key held repeats the step; it is then no scroll, zoom or pan. */
  repeatKey?: RepeatKey;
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
  /** The repeat modifier is held: the step goes to the same day of the other sprints too (FR-009). */
  repeat: boolean;
}

/** Whether the repeat key is down in an event's flags. */
export const repeatHeld = (
  key: RepeatKey | undefined,
  e: { ctrl: boolean; alt?: boolean; shift: boolean },
): boolean =>
  key === "ctrl" ? e.ctrl : key === "alt" ? e.alt === true : key === "shift" ? e.shift : false;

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
  const key = input.repeatKey;
  // Shift is a pan and Ctrl a zoom unless one of them is the repeat key; a pinch never edits.
  const stray =
    (input.shift && key !== "shift") ||
    (input.ctrl && key !== "ctrl") ||
    (input.ctrl && !Number.isInteger(input.deltaY));
  // Shift + wheel often arrives as a horizontal delta: with Shift as the repeat key it is the vertical move.
  const dy = input.shift && key === "shift" && input.deltaY === 0 ? input.deltaX : input.deltaY;
  const dx = dy === input.deltaY ? Math.abs(input.deltaX) : 0;
  const vertical = Math.abs(dy) > dx && !stray;
  const owner = fresh ? (input.onActivity && vertical ? "edit" : "scroll") : state.owner;
  const base = { owner, at: input.at, sum: fresh ? 0 : state.sum };
  const none = {
    state: { ...base, sum: 0 },
    action: "scroll" as const,
    fresh,
    notches: 0,
    repeat: false,
  };
  if (owner !== "edit" || !input.onActivity || !vertical) return none;
  const repeat = repeatHeld(key, input);
  const sum = base.sum + dy * (UNIT[input.deltaMode] ?? 1);
  if (Math.abs(sum) < NOTCH)
    return { state: { ...base, sum }, action: "edit", fresh, notches: 0, repeat };
  return { state: { ...base, sum: 0 }, action: "edit", fresh, notches: sum < 0 ? 1 : -1, repeat };
}

/** The steps a pointer has moved a boundary, `dx` pixels at `pxPerHour` (FR-006). */
export const stepsFromPx = (dx: number, pxPerHour: number, step = 0.5): number =>
  pxPerHour > 0 ? Math.round(dx / (pxPerHour * step)) || 0 : 0;

/** A press that moves this many pixels or more is a drag (051/FR-018). */
export const CLICK_SLOP = 3;

/**
 * Whether a press and its release on a bar are a click that opens the exact-hours card (051/FR-018): the pointer
 * moved less than 3 px. Without a recorded press (nothing moved it) it is a click.
 */
export const isClick = (
  down: { x: number; y: number } | undefined,
  up: { x: number; y: number },
): boolean => down === undefined || Math.hypot(up.x - down.x, up.y - down.y) < CLICK_SLOP;
