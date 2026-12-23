// What a sprint cell of the axis writes, from its width (no DOM measuring: an estimate of the text width). Pure.
import { monthDay, rangeText } from "../../../core/board/dateText.ts";
import type { SprintCellSprint } from "../../../core/board/sprintRows.ts";

/** Estimated width of a character of the 11 px sans caption (measured average of the names and dates), px. */
const CHAR_W = 6;
/** Space between two pieces of text, px (`--space-1.5`). */
const GAP_W = 6;
/** The cell's padding and the name's own (`--space-1` four times), px. */
const TEXT_PAD = 16;
/** A cut name keeps at least this many characters. */
const CUT_MIN_CHARS = 8;
/** The dates beside a name are cut with an ellipsis only if this many characters of them (the "…" included) show. */
const RANGE_CUT_MIN_CHARS = 5;
/** A gap says "No sprint" from this width, px. */
export const GAP_TEXT_MIN = 80;

export interface CellText {
  name?: string;
  range?: string;
  /** "4 working days left" (the current sprint). */
  left?: string;
  /** The name is cut with an ellipsis. */
  cut?: boolean;
  /** "S41" and its end day, when even the cut name does not fit. */
  short?: string;
  end?: string;
  /** The short name over the end day (a tall row), else side by side. */
  stacked?: boolean;
}

const textWidth = (text: string): number => text.length * CHAR_W;
const lineWidth = (...texts: (string | undefined)[]): number =>
  texts
    .filter((t): t is string => t !== undefined)
    .reduce((sum, t, i) => sum + textWidth(t) + (i > 0 ? GAP_W : 0), 0);

/** "4 working days left". */
export const daysLeftText = (days: number): string =>
  `${String(days)} working day${days === 1 ? "" : "s"} left`;

/**
 * The longest text that fits `width` px: name, dates and (current sprint) the days left; else name and dates; the
 * name with its dates cut by an ellipsis; the name; the name cut with an ellipsis; the short name with the end day; the short name; nothing.
 */
export function cellText(
  cell: SprintCellSprint,
  width: number,
  opts: { tall: boolean; left?: string },
): CellText {
  const avail = width - TEXT_PAD;
  const name = cell.label;
  const range = rangeText(cell.start, cell.end);
  const { left } = opts;
  if (left !== undefined && lineWidth(name, range, left) <= avail) return { name, range, left };
  if (lineWidth(name, range) <= avail) return { name, range };
  if (lineWidth(name) <= avail) {
    // The name fits, the dates do not: they are cut with an ellipsis rather than dropped.
    const room = Math.floor((avail - lineWidth(name) - GAP_W) / CHAR_W);
    if (room >= RANGE_CUT_MIN_CHARS)
      return { name, range: `${range.slice(0, room - 1).trimEnd()}…` };
    return { name };
  }
  if (avail >= CUT_MIN_CHARS * CHAR_W) return { name, cut: true };
  const end = monthDay(cell.end);
  if (opts.tall && avail >= Math.max(textWidth(cell.short), textWidth(end)))
    return { short: cell.short, end, stacked: true };
  if (!opts.tall && avail >= lineWidth(cell.short, end)) return { short: cell.short, end };
  if (avail >= textWidth(cell.short)) return { short: cell.short };
  return {};
}
