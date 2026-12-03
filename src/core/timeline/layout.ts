import type { Mark, Span } from "./types";

// Layout of what is drawn on a lane, in days of the axis (014; TIMELINE-30): spans of the same
// kind are one bar, blips too short to see join their neighbour, marks of one kind at one moment
// are one mark with a count, and marks never overlap on their line. Pure.

/** A bar narrower than this (days, about four hours) is a blip: the previous bar absorbs it. */
export const MIN_SPAN_DAYS = 0.15;
/** Marks of the same kind within this distance are one mark with a count. */
export const MARK_MERGE_DAYS = 0.03;
/** Pushes and comments within ten minutes are one bigger mark (a rebase and a forced push make many). */
export const BURST_DAYS = 10 / (24 * 60);
/** A bar is never narrower than its padding (px); a short one pushes its note to its end. */
export const MIN_BAR_PX = 16;

const sameBar = (a: Span, b: Span): boolean =>
  a.kind === b.kind &&
  a.label === b.label &&
  a.to >= b.from &&
  a.dashed === b.dashed &&
  a.waitTone === b.waitTone &&
  a.asleep === b.asleep &&
  a.notStarted === b.notStarted &&
  a.colour === b.colour;

/**
 * One bar per station: adjacent spans of the same kind and label join; a span narrower than
 * `minDays` joins the previous one (which keeps its label), except the last (it is the station
 * now) and the first. Asleep spans are never absorbed.
 */
export function mergeSpans(spans: readonly Span[], minDays = MIN_SPAN_DAYS): Span[] {
  const join = (into: Span, next: Span): void => {
    into.to = Math.max(into.to, next.to);
    if (next.start !== undefined) into.start = Math.min(into.start ?? next.start, next.start);
    if (next.end !== undefined) into.end = Math.max(into.end ?? next.end, next.end);
  };
  const out: Span[] = [];
  spans.forEach((span, index) => {
    const last = out.at(-1);
    const isLast = index === spans.length - 1;
    if (last && sameBar(last, span)) {
      join(last, span);
    } else if (last && !isLast && span.to - span.from < minDays && !span.asleep) {
      join(last, span);
    } else {
      out.push({ ...span });
    }
  });
  // A blip absorbed between two bars of the same kind makes them neighbours again.
  return out.reduce<Span[]>((all, span) => {
    const last = all.at(-1);
    if (last && sameBar(last, span)) join(last, span);
    else all.push(span);
    return all;
  }, []);
}

/**
 * The marks shown at rest are the problems only: conflicts, and the latest CI run when it
 * failed (a run still going is the latest: then nothing). The rest wait for the hover (TIMELINE-33).
 */
export function marksAtRest(marks: readonly Mark[]): Mark[] {
  const latestCi = marks
    .filter((m) => m.kind === "ci")
    .sort((a, b) => a.at - b.at)
    .at(-1);
  return marks.filter((m) => m.kind === "conflict" || (m === latestCi && m.tone === "bad"));
}

/** Each reviewer is its own mark. */
const NEVER_MERGED = new Set<Mark["kind"]>(["reviewer"]);
const BURSTS = new Set<Mark["kind"]>(["comment", "push"]);

/**
 * Marks of the same kind and tone at the same moment are one, with their count and tooltips
 * together, except reviewers. They sit on one line: `packMarks` spreads the ones that touch.
 */
export function layoutMarks(marks: readonly Mark[]): Mark[] {
  const merged: Mark[] = [];
  for (const mark of [...marks].sort((a, b) => a.at - b.at)) {
    const same = NEVER_MERGED.has(mark.kind)
      ? undefined
      : merged.find(
          (c) =>
            c.kind === mark.kind &&
            c.tone === mark.tone &&
            mark.at - c.at <= (BURSTS.has(mark.kind) ? BURST_DAYS : MARK_MERGE_DAYS),
        );
    if (same) {
      same.count += mark.count;
      same.tooltip = [...same.tooltip, ...mark.tooltip];
    } else {
      merged.push({ ...mark, tooltip: [...mark.tooltip] });
    }
  }
  return merged;
}

/**
 * Where the marks of a line go (px): each at its moment unless it would touch the previous one,
 * then just after it (`gap` apart); a line that would run past `width` is packed back from the
 * right edge. Marks sorted by moment.
 */
export function packMarks(
  marks: readonly { left: number; width: number }[],
  gap: number,
  width: number,
): number[] {
  const lefts: number[] = [];
  marks.forEach((mark, index) => {
    const prev = marks[index - 1];
    const previous = prev ? (lefts[index - 1] ?? 0) + prev.width + gap : Number.NEGATIVE_INFINITY;
    lefts.push(Math.max(mark.left, previous));
  });
  for (let index = marks.length - 1; index >= 0; index -= 1) {
    const next = lefts[index + 1];
    const limit = next === undefined ? width : next - gap;
    lefts[index] = Math.min(lefts[index] ?? 0, limit - (marks[index]?.width ?? 0));
  }
  return lefts;
}

/**
 * Where the note after a bar ("merged Fr 16", "finished We 21") starts, in px from the lane's left.
 * A note is anchored at a day; a short last bar (narrower than three paddings) ends past that day
 * because a bar is never narrower than its padding: the note moves to the bar's end then.
 */
export function notePosition(input: {
  /** Anchor, days of the axis. */
  anchor: number;
  totalDays: number;
  laneWidth: number;
  /** Right edge of the last bar (px), 0 without a bar. */
  barEnd: number;
  /** Width of that bar in days. */
  barDays: number;
}): number {
  const anchorPx = (input.anchor / (input.totalDays || 10)) * input.laneWidth;
  const short = (input.barDays / (input.totalDays || 10)) * input.laneWidth < MIN_BAR_PX * 3;
  return short && input.barEnd > anchorPx ? input.barEnd : anchorPx;
}
