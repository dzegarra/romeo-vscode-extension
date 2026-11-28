import type { TimelineRow } from "./types";

type Node = Pick<TimelineRow, "id" | "expandable" | "expanded"> & {
  children?: readonly Node[] | undefined;
};

/** Every visible row (its parents are open) with its depth; sections are not levels. */
function visible(rows: readonly Node[], depth = 0): { row: Node; depth: number }[] {
  return rows.flatMap((row) => [
    { row, depth },
    ...(row.expanded && row.children ? visible(row.children, depth + 1) : []),
  ]);
}

/** The ids to close for "Fold one level": every open row at the deepest open level. */
export function rowsToFold(rows: readonly Node[]): string[] {
  const open = visible(rows).filter((v) => v.row.expanded);
  const deepest = Math.max(-1, ...open.map((v) => v.depth));
  return open.filter((v) => v.depth === deepest).map((v) => v.row.id);
}

/** The ids to open for "Unfold one level": every expandable closed row at the shallowest closed level. */
export function rowsToUnfold(rows: readonly Node[]): string[] {
  const closed = visible(rows).filter((v) => v.row.expandable && !v.row.expanded);
  const shallowest = Math.min(Infinity, ...closed.map((v) => v.depth));
  return closed.filter((v) => v.depth === shallowest).map((v) => v.row.id);
}
