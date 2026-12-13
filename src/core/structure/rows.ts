// Row filters shared by both tabs of the project-structure panel (049).
import type { TreeRow } from "./model";

/**
 * "Only rows with a hint" (FR-012): keeps the rows that have a hint and their ancestors.
 * The rows are in tree order, so a row's descendants follow it with a greater depth (as `hidePast`).
 */
export function onlyHints(rows: readonly TreeRow[]): TreeRow[] {
  return rows.filter((row, i) => {
    if (row.hint) return true;
    for (let j = i + 1; j < rows.length && rows[j]!.depth > row.depth; j++) {
      if (rows[j]!.hint) return true;
    }
    return false;
  });
}
