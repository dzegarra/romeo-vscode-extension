// Where the date row's labels go around what is drawn over it (today's chip, marks) and under the pinned slot (058).
import { monthDay } from "../../../core/board/dateText.ts";
import type { ScaleLabel } from "../../../core/board/timeScale.ts";
import type { Day } from "../../../core/planner/dates.ts";

/** Room a label needs: about one character width each, px. */
const CHAR_W = 7;
/** The padding of today's chip, both sides (`--space-1`). */
const CHIP_PAD = 8;

export { CHAR_W, CHIP_PAD };

/** A label that starts with a month: "Nov 16", "Jan 2027", "Nov". */
/** A label with its month: "Mo 4" (a day) becomes "Jan 4", "14" (a week) "Jan 14". */
export function withMonth(text: string, month: string): string {
  const day = /^\p{L}{2} (\d+)$/u.exec(text);
  return `${month} ${day ? (day[1] ?? "") : text}`;
}

const MONTH_FIRST = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(?: |$)/;

/** A date-row label as drawn: where and what. */
export interface PlacedLabel {
  label: ScaleLabel;
  x: number;
  text: string;
}

/** Something drawn over the date row that labels give way to: today's chip, a mark. */
export interface Blocker {
  /** The anchor: labels starting from here (to `right`) move to the right edge; those before it keep the month. */
  x: number;
  left: number;
  right: number;
  /** The month the blocker itself shows (today's chip): it carries the month of a label it replaces. */
  month?: string;
}

/** "Dec": the month of a day. */
export const monthOf = (day: Day): string => monthDay(day).split(" ")[0] ?? "";

/**
 * Where each label goes given what is drawn over the row (today's chip, marks). A label a blocker covers is never
 * dropped without the blocker carrying it: one that starts before the blocker keeps its first word (the month) if
 * that fits; one that starts under it moves to its right edge, if it fits before the next label. Else it is hidden.
 * A hidden label that carried the month hands it on: the next visible label of that month shows it ("Dec 14"),
 * unless the blocker itself shows that month where the label was.
 */
export function placeLabels(
  labels: readonly ScaleLabel[],
  blockers: readonly Blocker[],
  width: number,
): PlacedLabel[] {
  const owes = new Set<ScaleLabel>();
  const carriesMonth = (l: ScaleLabel, text: string): boolean =>
    l.kind !== "month" && MONTH_FIRST.test(text);
  let cur: PlacedLabel[] = labels.map((label) => ({ label, x: label.x, text: label.text }));
  for (const b of blockers) {
    const next: PlacedLabel[] = [];
    cur.forEach((p, i) => {
      const w = p.text.length * CHAR_W + CHIP_PAD;
      if (p.x >= b.right || p.x + w <= b.left) {
        next.push(p);
        return;
      }
      const nextX = cur[i + 1]?.x ?? width;
      if (p.x < b.x) {
        // Only a month name is worth keeping (its first word); a weekday and number are the blocker's neighbours.
        const month = MONTH_FIRST.exec(p.text)?.[1];
        if (month !== undefined && month.length * CHAR_W + CHIP_PAD <= b.left - p.x)
          next.push({ ...p, text: month });
        else if (carriesMonth(p.label, p.text)) owes.add(p.label);
        return;
      }
      if (b.right + w <= nextX) next.push({ ...p, x: b.right });
      else if (carriesMonth(p.label, p.text) && b.month !== monthOf(p.label.day)) owes.add(p.label);
    });
    cur = next;
  }
  const kept = new Map(cur.map((p) => [p.label, p]));
  let owed: string | undefined;
  for (const label of labels) {
    const p = kept.get(label);
    if (!p) {
      if (owes.has(label)) owed = monthOf(label.day);
      continue;
    }
    if (owed !== undefined) {
      if (label.kind !== "month" && monthOf(label.day) === owed && !MONTH_FIRST.test(p.text))
        p.text = withMonth(p.text, owed);
      owed = undefined;
    }
  }
  return cur;
}

/**
 * The labels the pinned slot (the board's label column) covers when the board is scrolled: one whose left edge is
 * under it moves to the slot's edge if it fits before the next label, else it is hidden; the month it carried goes
 * to the next visible label ("Dec 14"). Done on the DOM at each scroll, not by drawing the axis again.
 */
export function pinLabels(
  placed: readonly PlacedLabel[],
  els: readonly HTMLElement[],
  slot: HTMLElement,
  dy: HTMLElement,
  width: number,
): void {
  const edge = slot.getBoundingClientRect().right - dy.getBoundingClientRect().left;
  let owed: string | undefined;
  placed.forEach((p, i) => {
    const el = els[i];
    if (!el) return;
    el.style.transform = "";
    el.style.visibility = "";
    delete el.dataset["carry"];
    let visible = true;
    if (p.x < edge) {
      const nextX = placed[i + 1]?.x ?? width;
      if (edge + el.offsetWidth <= nextX)
        el.style.transform = `translateX(${String(edge - p.x)}px)`;
      else {
        el.style.visibility = "hidden";
        visible = false;
      }
    }
    const carries = p.label.kind !== "month" && MONTH_FIRST.test(p.text);
    if (!visible) {
      if (carries) owed = monthOf(p.label.day);
      return;
    }
    if (owed !== undefined && !carries && p.label.kind !== "month" && owed === monthOf(p.label.day))
      el.dataset["carry"] = "";
    owed = undefined;
  });
}
