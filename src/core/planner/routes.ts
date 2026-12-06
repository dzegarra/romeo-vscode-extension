/** The routes of the arrows of the Release planner: rails in the inset gaps at sprint boundaries, rounded corners, a head, chevrons, entry points. Pure, in pixels of the board */
export interface Pt {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Length of the head of an arrow, in pixels: the line stops where it starts */
export const HEAD = 6;
export const RADIUS = 6;
/** How far above or below a card the horizontal run of an arrow is: the middle of the 8 px gap of Compact rows (Rule PLANNER-50) */
export const CHANNEL = 4;
/** Distance between two arrows that enter the same card */
export const ENTRY_STEP = 16;
/** A target starting this close after the end of the source is a neighbour: a chevron, no line */
export const CHEVRON_REACH = 24;
/** The last straight piece of an arrow is longer than its head plus this */
export const LAST_PIECE = HEAD + 4;
/** A piece shorter than this is drawn with a sharp corner */
const SHARP = 4;

const ORIGIN: Pt = { x: 0, y: 0 };
/** A point of a route by index: a route has all of the points it is asked for */
const pt = (points: readonly Pt[], index: number): Pt => points[index] ?? ORIGIN;
const mid = (box: Box): number => box.y + box.h / 2;
const right = (box: Box): number => box.x + box.w;
const bottom = (box: Box): number => box.y + box.h;
const fmt = (value: number): string => String(Math.round(value * 100) / 100);

// Rule PLANNER-56
/**
 * The path through the points with rounded corners (radius 6, sharp when a piece is shorter than about 4 px), the
 * line cut `head` pixels before the last point so it stops where the head starts (the head is a marker of 6 px), less
 * when the last piece is shorter, so it never turns back
 */
export function roundedPath(points: readonly Pt[], radius = RADIUS, head = HEAD): string {
  const pts = points.map((point) => ({ ...point }));
  if (head && pts.length >= 2) {
    const last = pt(pts, pts.length - 1);
    const before = pt(pts, pts.length - 2);
    const length = Math.hypot(last.x - before.x, last.y - before.y) || 1;
    // A last piece shorter than the head (into a card from the row gap, CHANNEL px away) is cut short of its corner,
    // not past it: past it the line turns back and the head points away, at the next card. The head overlaps the edge.
    const cut = Math.min(head, Math.max(0, length - 1));
    last.x -= ((last.x - before.x) / length) * cut;
    last.y -= ((last.y - before.y) / length) * cut;
  }
  let d = `M ${fmt(pt(pts, 0).x)} ${fmt(pt(pts, 0).y)}`;
  for (let index = 1; index < pts.length - 1; index += 1) {
    const prev = pt(pts, index - 1);
    const here = pt(pts, index);
    const next = pt(pts, index + 1);
    const l1 = Math.hypot(here.x - prev.x, here.y - prev.y);
    const l2 = Math.hypot(next.x - here.x, next.y - here.y);
    const k = Math.min(radius, l1 / 2, l2 / 2);
    if (k < SHARP / 2) {
      d += ` L ${fmt(here.x)} ${fmt(here.y)}`;
      continue;
    }
    d += ` L ${fmt(here.x - ((here.x - prev.x) / l1) * k)} ${fmt(here.y - ((here.y - prev.y) / l1) * k)} Q ${fmt(
      here.x,
    )} ${fmt(here.y)} ${fmt(here.x + ((next.x - here.x) / l2) * k)} ${fmt(here.y + ((next.y - here.y) / l2) * k)}`;
  }
  const end = pt(pts, pts.length - 1);
  return `${d} L ${fmt(end.x)} ${fmt(end.y)}`;
}

/** The direction of the last piece (where the head points): from the point before the end to the end */
export function headAngle(points: readonly Pt[]): number {
  const last = pt(points, points.length - 1);
  const before = pt(points, points.length - 2);
  return (Math.atan2(last.y - before.y, last.x - before.x) * 180) / Math.PI;
}

/** The ">" in the gap between two neighbours */
export function chevronPath(a: Box, b: Box): string {
  const x = (right(a) + b.x) / 2;
  const y = Math.max(a.y, b.y) + Math.min(a.h, b.h) / 2;
  return `M ${fmt(x - 2.5)} ${fmt(y - 4.5)} L ${fmt(x + 2)} ${fmt(y)} L ${fmt(x - 2.5)} ${fmt(y + 4.5)}`;
}

const rowsOverlap = (a: Box, b: Box): boolean => a.y < bottom(b) && b.y < bottom(a);

// Rule PLANNER-57
/** Side by side: the target starts at most 24 px after the end of the source, and their rows overlap */
export function areNeighbours(from: Box, to: Box): boolean {
  return to.x >= right(from) - 1 && to.x - right(from) <= CHEVRON_REACH && rowsOverlap(from, to);
}

/** Where an arrow comes into its target: the left or right edge (a side), the top or the bottom through the row gap */
export type EntrySide = "left" | "right" | "top" | "bottom";

export interface RouteContext {
  /**
   * The x of the sprint boundaries (sorted), the days where one sprint ends and the next starts: the vertical runs
   * follow the inset gap at the boundary of the source card's sprint (the cards of both sprints are inset from it)
   */
  boundaries: readonly number[];
  /** 'bottom': always come in from below (the lanes with a meter above the first card) */
  entry?: "auto" | "bottom";
}

/** Where a rail goes when no boundary is known on that side: the middle of the inset gap */
const GAP = 10;

/** The vertical gap at the boundary just after `x` (3 px or more away), else the next one */
const railAfter = (x: number, ctx: RouteContext): number =>
  ctx.boundaries.find((boundary) => boundary - x >= 3) ?? x + GAP;
/** The vertical gap at the boundary just before `x` */
const railBefore = (x: number, ctx: RouteContext): number =>
  [...ctx.boundaries].reverse().find((boundary) => x - boundary >= 3) ?? x - GAP;

const horizontalOverlap = (a: Box, b: Box): number =>
  Math.min(right(a), right(b)) - Math.max(a.x, b.x);

// Rule PLANNER-56
/**
 * How an arrow comes into the target, as a decision table: a target to the right of the source in the same rows is
 * entered from its left side (the run in the gap before it is long enough for the head); a target to the left in the
 * same rows, from its right side when the run is long enough; stacked cards, from the top or the bottom; anything else
 * from the top (target below) or the bottom (target above) through the row gap
 */
export function entrySide(from: Box, to: Box, ctx: RouteContext): EntrySide {
  if (ctx.entry === "bottom") {
    return "bottom";
  }
  const stacked = horizontalOverlap(from, to) >= 12;
  if (stacked) {
    return to.y >= bottom(from) ? "top" : "bottom";
  }
  if (to.x >= right(from)) {
    if (rowsOverlap(from, to)) {
      return "left";
    }
    return to.y > from.y ? "top" : "bottom";
  }
  // To the left of the source
  if (rowsOverlap(from, to) && from.x - 4 - right(to) >= LAST_PIECE) {
    return "right";
  }
  return to.y > from.y ? "top" : "bottom";
}

export interface Route {
  kind: "line" | "chevron";
  points: Pt[];
  /** Where the head points at the end of the line */
  side: EntrySide;
}

// Rule PLANNER-58
/** The point of the i-th of n arrows that enter the same side of a card, centred and `ENTRY_STEP` apart (closer on a short card) */
export function entryOffset(index: number, count: number, length: number): number {
  if (count <= 1) {
    return length / 2;
  }
  const step = Math.min(ENTRY_STEP, (length - 8) / (count - 1));
  return length / 2 + (index - (count - 1) / 2) * step;
}

/** The x of an entry from the top or bottom: from 16 px inside the left edge, one step per arrow, kept inside the card */
function verticalEntry(to: Box, index: number, fromRight: boolean): number {
  const offset = Math.min(to.w - 8, 16 + index * ENTRY_STEP);
  return fromRight ? right(to) - offset : to.x + offset;
}

// Rule PLANNER-56
/**
 * The route of an arrow from a predecessor to a successor, on rails: it leaves the right edge of the source (the left
 * edge when the target is to the left), runs in the inset gap at the sprint boundary, along the gap between the rows and goes
 * into the target; the last straight piece is longer than the head. `index` and `count` separate the arrows that enter
 * the same side of the target; `exitDy` moves the start up or down from the middle of the source
 */
export function routeArrow(
  from: Box,
  to: Box,
  ctx: RouteContext,
  index = 0,
  count = 1,
  exitDy = 0,
): Route {
  // Side by side in the same row, in either layout: a chevron in the gap (Rule PLANNER-57)
  if (areNeighbours(from, to)) {
    return { kind: "chevron", points: [], side: "left" };
  }
  const side = entrySide(from, to, ctx);
  // A long link leaves at its own height when its card has several (Rule PLANNER-60)
  const sy = mid(from) + exitDy;
  const rightOfFrom = right(from);
  const stacked = horizontalOverlap(from, to) >= 12;
  const forward = !stacked && to.x >= rightOfFrom;
  const start: Pt = forward || stacked ? { x: rightOfFrom, y: sy } : { x: from.x, y: sy };
  const xRun = forward || stacked ? railAfter(rightOfFrom, ctx) : railBefore(from.x, ctx);
  if (side === "left" || side === "right") {
    const ty = to.y + entryOffset(index, count, to.h);
    const end: Pt = { x: side === "left" ? to.x : right(to), y: ty };
    if (Math.abs(ty - sy) < 1 && Math.abs(end.x - start.x) > 0) {
      return { kind: "line", points: [start, end], side };
    }
    return { kind: "line", points: [start, { x: xRun, y: sy }, { x: xRun, y: ty }, end], side };
  }
  const channel = side === "top" ? to.y - CHANNEL : bottom(to) + CHANNEL;
  const ex = verticalEntry(to, index, !forward && !stacked);
  const end: Pt = { x: ex, y: side === "top" ? to.y : bottom(to) };
  if (
    stacked &&
    Math.abs(Math.abs(side === "top" ? to.y - bottom(from) : from.y - bottom(to))) <= 20
  ) {
    // Straight down (or up) between two cards that are one row apart
    const x = Math.max(from.x, to.x) + 16 + index * ENTRY_STEP;
    const exit: Pt = { x, y: side === "top" ? bottom(from) : from.y };
    return { kind: "line", points: [exit, { x, y: end.y }], side };
  }
  const points: Pt[] = [start, { x: xRun, y: sy }];
  if (Math.abs(channel - sy) >= 1) {
    points.push({ x: xRun, y: channel });
  }
  points.push({ x: ex, y: channel }, end);
  return { kind: "line", points, side };
}

/** Distance between the stubs (and tags) of the long links of one card: a tag is 18 px high */
export const TAG_STEP = 20;

// Rule PLANNER-60
export const LONG_ROWS = 6;
/** Far away along the days: more than this many weeks apart (about one screen at the default zoom) */
export const LONG_WEEKS = 12;

/**
 * A long link: the other end is in another lane, more than about 6 rows away, or more than 12 weeks away (about one
 * screen), so a stub and a tag stand for it until a card is hovered
 */
export function isLongLink(
  from: Box,
  to: Box,
  info: { sameLane: boolean; rowPitch: number; pxPerWeek: number },
): boolean {
  return (
    !info.sameLane ||
    Math.abs(mid(from) - mid(to)) > LONG_ROWS * info.rowPitch ||
    Math.abs(from.x - to.x) > LONG_WEEKS * info.pxPerWeek
  );
}

/** Length of the stub of a long link along its route, its head included */
export const STUB = 24;

/** The first `length` px of a polyline */
export function routeStart(points: readonly Pt[], length = STUB): Pt[] {
  const start = points.at(0);
  if (!start) {
    return [];
  }
  const out: Pt[] = [start];
  let left = length;
  for (let index = 1; index < points.length; index += 1) {
    const a = pt(points, index - 1);
    const b = pt(points, index);
    const piece = Math.hypot(b.x - a.x, b.y - a.y);
    if (piece >= left) {
      out.push({
        x: a.x + ((b.x - a.x) / (piece || 1)) * left,
        y: a.y + ((b.y - a.y) / (piece || 1)) * left,
      });
      return out;
    }
    out.push(b);
    left -= piece;
  }
  return out;
}

/** The last `length` px of a polyline */
export function routeEnd(points: readonly Pt[], length = STUB): Pt[] {
  return routeStart([...points].reverse(), length).reverse();
}

/** Where a tag sits: its left end, its right end or its middle at the point */
export interface TagSpot extends Pt {
  align: "start" | "end" | "center";
  /** Which way the tag moves along its line when another tag is in its place (spreadTags): one of ±x, ±y */
  slide?: Pt;
}

/** Half of the smallest gap between two rows of cards (Compact, 8 px): a tag in it covers as little as possible of the cards */
const ROW_GAP_HALF = 4;

// Rule PLANNER-60
/**
 * Where the two tags of a long link sit on its route. Near the source: where the line crosses the gap under (or over)
 * its row, the tag centred on the line; a straight line has it right after the stub. Near the target: on the last
 * horizontal piece, ending just before the corner that turns into the card; a line that comes in from the side has it
 * right before the stub
 */
export function tagSpots(
  points: readonly Pt[],
  from: Box,
  to: Box,
): { out: TagSpot; into: TagSpot } {
  const start = points.at(0) ?? { x: right(from), y: mid(from) };
  const end = points.at(-1) ?? { x: to.x, y: mid(to) };
  const pieces = points.slice(1).map((b, index) => ({ a: pt(points, index), b }));
  const vertical = pieces.find(({ a, b }) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) >= 1);
  const leavesRight = start.x >= right(from) - 0.5;
  let out: TagSpot = {
    x: start.x + (leavesRight ? STUB + 2 : -(STUB + 2)),
    y: start.y,
    align: leavesRight ? "start" : "end",
    slide: { x: leavesRight ? 1 : -1, y: 0 },
  };
  if (vertical) {
    const down = vertical.b.y > vertical.a.y;
    const wanted = down ? bottom(from) + ROW_GAP_HALF : from.y - ROW_GAP_HALF;
    const low = Math.min(vertical.a.y, vertical.b.y);
    const high = Math.max(vertical.a.y, vertical.b.y);
    const y = wanted >= low && wanted <= high ? wanted : (low + high) / 2;
    out = { x: vertical.a.x, y, align: "center", slide: { x: 0, y: down ? 1 : -1 } };
  }
  const lastIndex = pieces.length - 1;
  let horizontalIndex = -1;
  pieces.forEach(({ a, b }, index) => {
    if (Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) >= 1) {
      horizontalIndex = index;
    }
  });
  let into: TagSpot = { x: end.x, y: end.y - STUB - 2, align: "center", slide: { x: 0, y: -1 } };
  const piece = pieces[horizontalIndex];
  if (piece) {
    const { a, b } = piece;
    const rightward = b.x > a.x;
    if (horizontalIndex === lastIndex) {
      // Into the side of the card: the tag before the stub
      into = {
        x: rightward ? b.x - STUB - 2 : b.x + STUB + 2,
        y: b.y,
        align: rightward ? "end" : "start",
        slide: { x: rightward ? -1 : 1, y: 0 },
      };
    } else {
      // Along the row gap, then into the top or the bottom: the tag ends before the corner
      into = {
        x: rightward ? b.x - 10 : b.x + 10,
        y: b.y,
        align: rightward ? "end" : "start",
        slide: { x: rightward ? -1 : 1, y: 0 },
      };
    }
  }
  return { out, into };
}

/** Height of a tag, and the room kept between two tags */
const TAG_H = 18;
const TAG_GAP = 4;
/** How far a tag may be pushed along its line before it is left where it is */
const MAX_SLIDE = 400;

/** The width of a tag: 10.5 px monospace (about 6.4 px a character), 6 px padding and a 1 px border on each side */
export const tagWidth = (text: string): number => Math.ceil(text.length * 6.4) + 14;

const tagBox = (spot: TagSpot, width: number): Box => {
  let x = spot.x - width / 2;
  if (spot.align === "start") {
    x = spot.x;
  } else if (spot.align === "end") {
    x = spot.x - width;
  }
  return { x, y: spot.y - TAG_H / 2, w: width, h: TAG_H };
};

const boxesOverlap = (a: Box, b: Box): boolean =>
  a.x < right(b) + TAG_GAP &&
  b.x < right(a) + TAG_GAP &&
  a.y < bottom(b) + TAG_GAP &&
  b.y < bottom(a) + TAG_GAP;

// Rule PLANNER-60
/**
 * The tags, moved so that none covers another that can show with it: in order, a tag that lands on one already placed
 * slides along its own line (`slide`: down or up a vertical run, back along a horizontal one) until it is clear. Links
 * out of one card share the rail between the columns and links into one card share the row gap above it, so their tags
 * would otherwise sit on the same spot. `keys`: the cards whose hover shows the tag; two tags with no key in common never
 * show together and may overlap (none given: every tag can show with every other). A tag pushed further than
 * `MAX_SLIDE` stays where it was
 */
export function spreadTags(
  tags: readonly (TagSpot & { width: number; keys?: readonly string[] })[],
): Pt[] {
  const all: Box[] = [];
  const byKey = new Map<string, Box[]>();
  const blockers = (keys: readonly string[] | undefined): Box[] =>
    keys ? [...new Set(keys.flatMap((key) => byKey.get(key) ?? []))] : all;
  return tags.map((tag) => {
    const slide = tag.slide ?? { x: 0, y: 1 };
    const placed = blockers(tag.keys);
    let box = tagBox(tag, tag.width);
    let moved = 0;
    for (let blocker = placed.find((other) => boxesOverlap(box, other)); blocker;) {
      let step = 0;
      if (slide.x > 0) {
        step = right(blocker) + TAG_GAP - box.x;
      } else if (slide.x < 0) {
        step = right(box) + TAG_GAP - blocker.x;
      } else if (slide.y > 0) {
        step = bottom(blocker) + TAG_GAP - box.y;
      } else {
        step = bottom(box) + TAG_GAP - blocker.y;
      }
      moved += Math.max(step, 1);
      box = {
        ...box,
        x: box.x + slide.x * Math.max(step, 1),
        y: box.y + slide.y * Math.max(step, 1),
      };
      blocker = moved > MAX_SLIDE ? undefined : placed.find((other) => boxesOverlap(box, other));
    }
    if (moved > MAX_SLIDE) {
      box = tagBox(tag, tag.width);
    }
    all.push(box);
    for (const key of tag.keys ?? []) {
      byKey.set(key, [...(byKey.get(key) ?? []), box]);
    }
    return {
      x: tag.x + (box.x - tagBox(tag, tag.width).x),
      y: tag.y + (box.y - tagBox(tag, tag.width).y),
    };
  });
}
