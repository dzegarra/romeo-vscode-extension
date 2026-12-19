/** The geometry of the Release planner's board: where a day, a sprint or a scroll position is. Pure, in days (no column index) */
import { scrollAfterZoom } from "../timeline/zoom";
import type { Day } from "./dates";

/** A day: the UTC day number, defined in `dates.ts` */
export type { Day };

/** Width of the fixed lane labels, in pixels */
export const LABEL_W = 200;
/** Width of the Capacity planner's team column (By team): the team's cell, left of the lane labels (051/FR-006) */
export const TEAM_COL_W = 112;
/** The Capacity planner's pinned columns: at least By team's two (team + labels); one width in all three views, and where it starts (051/FR-019) */
export const PINNED_MIN_W = LABEL_W + TEAM_COL_W;
/** Height of the axis row */
export const AXIS_H = 56;
/** Space either side of a card inside its days, by level: nested borders step in and never touch (PLANNER-31) */
export const INSET = { epic: 2, feature: 6, item: 10 } as const;
export type CardLevel = keyof typeof INSET;
/** How far a PBI card sits inside the box of its Feature */
export const NEST_INSET = INSET.item - INSET.feature;

// FR-005: pixels per week, the narrowest first; below 80 is the eagle view (PLANNER-199)
export const ZOOM_STEPS = [30, 40, 60, 80, 120, 160, 200, 240] as const;
export const DEFAULT_PX_PER_WEEK = 80;
export const DEFAULT_STEP = ZOOM_STEPS.indexOf(DEFAULT_PX_PER_WEEK);
export const isEagle = (pxPerWeek: number): boolean => pxPerWeek < DEFAULT_PX_PER_WEEK;

/** A step that exists (a saved state can hold anything); anything else gives the default */
export const clampStep = (step: unknown): number =>
  typeof step === "number" && Number.isInteger(step)
    ? Math.min(ZOOM_STEPS.length - 1, Math.max(0, step))
    : DEFAULT_STEP;
export const pxPerWeekOf = (step: number): number =>
  ZOOM_STEPS[clampStep(step)] ?? DEFAULT_PX_PER_WEEK;

/** Where a day starts from the left of the days area: (day - release start) x pxPerWeek / 7 */
export const dayX = (day: Day, releaseStart: Day, pxPerWeek: number): number =>
  ((day - releaseStart) * pxPerWeek) / 7;

/** From the left of the board: the label column comes first */
export const boardX = (day: Day, releaseStart: Day, pxPerWeek: number): number =>
  LABEL_W + dayX(day, releaseStart, pxPerWeek);

/** The day at a distance from the left of the days area (the inverse of `dayX`, fractional) */
export const dayAtX = (x: number, releaseStart: Day, pxPerWeek: number): number =>
  releaseStart + (x * 7) / pxPerWeek;

/** The whole day under a pixel of the board (the label column gives the release start) */
export const dayUnder = (boardLeft: number, releaseStart: Day, pxPerWeek: number): Day =>
  Math.floor(dayAtX(boardLeft - LABEL_W, releaseStart, pxPerWeek));

/** A sprint covers `[start, finish + 1)`: its finish day is a whole day of it */
export const sprintSpan = (start: Day, finish: Day): { from: Day; to: Day } => ({
  from: start,
  to: finish + 1,
});

/** Whether a day is inside a half-open span */
export const inSpan = (day: Day, span: { from: Day; to: Day }): boolean =>
  day >= span.from && day < span.to;

// PLANNER-31
/** A card over `[from, to)` (to excluded), inset on both sides by its level so two neighbours do not touch */
export function spanBox(
  from: Day,
  to: Day,
  releaseStart: Day,
  pxPerWeek: number,
  level: CardLevel = "feature",
): { x: number; w: number } {
  const end = Math.max(from, to);
  const x = boardX(from, releaseStart, pxPerWeek);
  return {
    x: x + INSET[level],
    w: Math.max(0, boardX(end, releaseStart, pxPerWeek) - x - 2 * INSET[level]),
  };
}

/** The position of a day on the release strip, 0 to 100 */
export function percentOfDay(day: Day, start: Day, end: Day): number {
  const span = end - start;
  return span <= 0 ? 0 : Math.max(0, Math.min(100, ((day - start) / span) * 100));
}

export interface ScrollBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The days on screen (fractional): the label column covers the first pixels of the viewport */
export function visibleDays(
  box: ScrollBox,
  releaseStart: Day,
  pxPerWeek: number,
): { from: Day; to: Day } {
  return {
    from: dayAtX(box.left, releaseStart, pxPerWeek),
    to: dayAtX(box.left + Math.max(0, box.width - LABEL_W), releaseStart, pxPerWeek),
  };
}

/** The scroll position that puts a day in the middle of what the labels leave visible */
export const scrollToDay = (
  day: Day,
  releaseStart: Day,
  pxPerWeek: number,
  width: number,
): number => Math.max(0, dayX(day, releaseStart, pxPerWeek) - Math.max(0, width - LABEL_W) / 2);

/** Whether a span is entirely out of the viewport (the "Today" button shows) */
export function spanOutOfView(
  span: { from: Day; to: Day },
  box: ScrollBox,
  releaseStart: Day,
  pxPerWeek: number,
): boolean {
  const visible = visibleDays(box, releaseStart, pxPerWeek);
  return span.to <= visible.from || span.from >= visible.to;
}

/** Rendering window: what to draw, in days (whole 7-day buckets from the release start) and in pixels of height */
export interface RenderWindow {
  d0: Day;
  d1: Day;
  y0: number;
  y1: number;
}

export const DAY_MARGIN = 14;
export const DAY_BUCKET = 7;
const ROW_BUCKET = 240;

/** The window for a scroll position: visible days +- 14, rounded out to 7-day buckets, and 240 px row buckets */
export function renderWindow(box: ScrollBox, releaseStart: Day, pxPerWeek: number): RenderWindow {
  const { from, to } = visibleDays(box, releaseStart, pxPerWeek);
  return {
    d0: releaseStart + Math.floor((from - DAY_MARGIN - releaseStart) / DAY_BUCKET) * DAY_BUCKET,
    d1: releaseStart + Math.ceil((to + DAY_MARGIN - releaseStart) / DAY_BUCKET) * DAY_BUCKET,
    y0: Math.max(0, Math.floor(box.top / ROW_BUCKET) * ROW_BUCKET - ROW_BUCKET),
    y1: (Math.floor((box.top + box.height) / ROW_BUCKET) + 2) * ROW_BUCKET,
  };
}

/** The same window as a string: what `useSyncExternalStore` compares */
export const windowKey = (window: RenderWindow): string =>
  `${String(window.d0)},${String(window.d1)},${String(window.y0)},${String(window.y1)}`;

export function parseWindowKey(key: string): RenderWindow {
  const [d0 = 0, d1 = 0, y0 = 0, y1 = 0] = key.split(",").map(Number);
  return { d0, d1, y0, y1 };
}

/** Whether something at `y` with height `h` over `[from, to)` is inside the window */
export function inWindow(
  window: RenderWindow,
  box: { y: number; h: number; from: Day; to: Day },
): boolean {
  return (
    box.y + box.h >= window.y0 && box.y <= window.y1 && box.to > window.d0 && box.from < window.d1
  );
}

/** After a zoom: the scroll that keeps the day under `cursorX` (from the left of the viewport) where it was */
export function scrollAfterStep(
  scrollLeft: number,
  cursorX: number,
  oldW: number,
  newW: number,
): number {
  return scrollAfterZoom(scrollLeft, cursorX, LABEL_W, newW / oldW);
}

/**
 * A box of the board (x from the left of the canvas, y from the top of the body under the axis) is entirely visible in
 * the scroller: not under the pinned labels nor under the sticky axis. A click on a tag scrolls only when it is not
 */
export function boxInView(
  box: { x: number; y: number; w: number; h: number },
  view: {
    scrollLeft: number;
    scrollTop: number;
    width: number;
    height: number;
    covered?: number;
    /** The real height of the sticky axis (`axisHeight` of the board); `AXIS_H` when left out */
    axis?: number;
  },
): boolean {
  const axis = view.axis ?? AXIS_H;
  const top = axis + box.y;
  return (
    box.x >= view.scrollLeft + LABEL_W &&
    box.x + box.w <= view.scrollLeft + view.width - (view.covered ?? 0) &&
    top >= view.scrollTop + axis &&
    top + box.h <= view.scrollTop + view.height
  );
}
