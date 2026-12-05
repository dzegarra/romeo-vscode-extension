/** The flags of the release strip: today and the marks written over it, placed so none touches another. Pure */
import { percentOfDay, type Day } from "./geometry";

/** Flags closer than this (px) are not written: the pole and its tooltip stay */
const FLAG_GAP = 8;
/** Padding and border of a flag, around its text */
const FLAG_CHROME = 16;
/** Longer names are cut with an ellipsis: keep in sync with the strip's css */
const FLAG_MAX = 220;
/** Room kept between "sprints created until..." and the start and end texts */
const TEXT_GAP = 12;

/** A mark on the strip (FR-010: part 1 has no Delivery Plan milestones; the range's own marks go here) */
export interface StripMark {
  day: Day;
  label: string;
}

export interface FlagBox {
  /** The side of its pole it hangs on */
  side: "left" | "right";
  /** Px from the left edge of the strip */
  left: number;
  right: number;
}

export interface PlacedMark {
  mark: StripMark;
  pct: number;
  /** Undefined: there is no room for the flag */
  flag?: FlagBox;
}

export type TextWidth = (text: string) => number;

/** A flag hangs to the right of its pole, and to the left when it would leave the strip; undefined when it fits on neither side */
function flagBox(
  x: number,
  text: string,
  stripWidth: number,
  textWidth: TextWidth,
): FlagBox | undefined {
  const width = Math.min(FLAG_MAX, textWidth(text) + FLAG_CHROME);
  if (x + width <= stripWidth) {
    return { side: "right", left: x, right: x + width };
  }
  return x >= width ? { side: "left", left: x - width, right: x } : undefined;
}

/** Where the flags go: "today" first, then the marks in day order, each one needing room after the last one written */
export function placeFlags(
  marks: readonly StripMark[],
  range: { start: Day; end: Day; today: Day },
  stripWidth: number,
  textWidth: TextWidth,
  todayLabel = "today",
): { today?: FlagBox; marks: PlacedMark[] } {
  const { start, end, today } = range;
  const at = (pct: number): number => (pct / 100) * stripWidth;
  const todayFlag = flagBox(at(percentOfDay(today, start, end)), todayLabel, stripWidth, textWidth);
  const clearOfToday = (box: FlagBox): boolean =>
    !todayFlag || box.right + FLAG_GAP <= todayFlag.left || box.left >= todayFlag.right + FLAG_GAP;
  let last = -Infinity;
  const placed = [...marks]
    .sort((a, b) => a.day - b.day)
    .map((mark): PlacedMark => {
      const pct = percentOfDay(mark.day, start, end);
      const box = flagBox(at(pct), mark.label, stripWidth, textWidth);
      if (!box || box.left < last + FLAG_GAP || !clearOfToday(box)) {
        return { mark, pct };
      }
      last = box.right;
      return { mark, pct, flag: box };
    });
  return { today: todayFlag, marks: placed };
}

/** "Sprints created until..." is centred on its day, and only written when it does not touch the start and end texts */
export function createdLabelFits(
  label: { text: string; pct: number },
  edges: { start: string; end: string },
  stripWidth: number,
  textWidth: TextWidth,
): boolean {
  const x = (label.pct / 100) * stripWidth;
  const half = textWidth(label.text) / 2;
  return (
    x - half >= textWidth(edges.start) + TEXT_GAP &&
    x + half <= stripWidth - textWidth(edges.end) - TEXT_GAP
  );
}

/** The width of a text in the font of a canvas context; an estimate where there is none */
export function textWidthIn(
  context: { font: string; measureText(text: string): { width: number } } | null,
  font: string,
): TextWidth {
  if (!context) {
    return (text) => text.length * 5.7;
  }
  context.font = font;
  return (text) => Math.ceil(context.measureText(text).width);
}
