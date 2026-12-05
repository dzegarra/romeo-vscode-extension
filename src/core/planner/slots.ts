// The slots of one cadence on the board: where each sprint is drawn and where there is none (the header
// row and the lane backdrop share this, so they agree). Pure, in days, half-open `[from, to)`.
import type { CadenceSprint } from "./cadences";
import { isWeekday, type Day } from "./dates";

export interface SprintSlot {
  sprint: CadenceSprint;
  from: Day;
  to: Day;
  projected: boolean;
}

export interface GapSlot {
  from: Day;
  to: Day;
}

/**
 * A sprint runs from its start over the days off after its finish, to the first working day (the next Monday),
 * never past the next sprint's start. Where the next sprint starts later than that, every day from that working
 * day to its start is a gap: the working days without a sprint, and the weekend after them, so the next sprint
 * begins at its own start. Slots and gaps are contiguous (a slot's `to` is the next slot's or gap's `from`).
 */
export function cadenceSlots(sprints: readonly CadenceSprint[]): {
  slots: SprintSlot[];
  gaps: GapSlot[];
} {
  const slots: SprintSlot[] = [];
  const gaps: GapSlot[] = [];
  sprints.forEach((sprint, i) => {
    let to = sprint.end + 1;
    while (!isWeekday(to)) to++;
    const next = sprints[i + 1];
    const end = next ? Math.min(to, next.start) : to;
    slots.push({ sprint, from: sprint.start, to: end, projected: !!sprint.projected });
    if (next && next.start > end) gaps.push({ from: end, to: next.start });
  });
  return { slots, gaps };
}
