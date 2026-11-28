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

type SectionNode = { id: string; folded: boolean; rows: readonly Node[] };

/**
 * The corner's "Fold one level", with the sections as the outermost level: the rows of the open
 * sections fold first, deepest level first; with no open row left, the open sections fold.
 */
export function levelToFold<S extends string>(
  sections: readonly (SectionNode & { id: S })[],
): { rows: string[] } | { sections: S[] } | undefined {
  const rows = rowsToFold(sections.filter((s) => !s.folded).flatMap((s) => s.rows));
  if (rows.length) return { rows };
  const open = sections.filter((s) => !s.folded && s.rows.length).map((s) => s.id);
  return open.length ? { sections: open } : undefined;
}

/**
 * The corner's "Unfold one level": the folded sections (with rows) open first; with every
 * section open, the shallowest closed level of rows opens.
 */
export function levelToUnfold<S extends string>(
  sections: readonly (SectionNode & { id: S })[],
): { rows: string[] } | { sections: S[] } | undefined {
  const folded = sections.filter((s) => s.folded && s.rows.length).map((s) => s.id);
  if (folded.length) return { sections: folded };
  const rows = rowsToUnfold(sections.flatMap((s) => s.rows));
  return rows.length ? { rows } : undefined;
}
