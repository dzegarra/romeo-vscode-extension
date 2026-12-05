/** Packing of the Features of an unfolded Epic into rows, by day intervals. Pure */
import type { Day } from "./geometry";

export interface Packable {
  /** The days the card takes, `[from, to)`: an open Feature takes its box, PBIs included */
  from: Day;
  to: Day;
  /** Height in pixels */
  h: number;
}

export interface PackedRow<T extends Packable> {
  items: T[];
  /** Height of the row: the tallest of its cards */
  h: number;
}

/** Whether two half-open day intervals share a day */
export const overlaps = (a: { from: Day; to: Day }, b: { from: Day; to: Day }): boolean =>
  a.from < b.to && b.from < a.to;

/**
 * First fit, in the given order: a card goes into the first row where its days do not overlap any card already there,
 * else into a new row (PLANNER-49). Two neighbours that touch (one ends the day the other starts) share a row
 */
export function packRows<T extends Packable>(items: readonly T[]): PackedRow<T>[] {
  const rows: PackedRow<T>[] = [];
  for (const item of items) {
    const row = rows.find((candidate) => candidate.items.every((other) => !overlaps(item, other)));
    if (row) {
      row.items.push(item);
      row.h = Math.max(row.h, item.h);
    } else {
      rows.push({ items: [item], h: item.h });
    }
  }
  return rows;
}
