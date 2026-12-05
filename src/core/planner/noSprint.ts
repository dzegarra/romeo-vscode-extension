/** The grid of the "No sprint" line of an open Feature: rows of same-width chips, one per PBI. Pure */

/** Pixels of the grid */
export const NO_SPRINT = {
  /** Height of one row of chips */
  row: 22,
  /** Space inside the dashed border, left and right */
  pad: 8,
  /** Width kept for the "No sprint" label */
  label: 60,
  /** Space between two chips, and between the label and the first chip */
  gap: 10,
  /** The narrowest chip: the id badge, a few letters of the title and the effort */
  chipMin: 150,
} as const;

/** A place inside the line, from its top left corner */
export interface NoSprintCell {
  x: number;
  y: number;
  w: number;
}

export interface NoSprintGrid {
  /** Height of the whole line */
  h: number;
  /** True when the line is too narrow for the label and a chip: the label gets its own first row */
  labelRow: boolean;
  /** One per PBI, in order */
  cells: NoSprintCell[];
}

// Rule PLANNER-51
/**
 * Lays out `count` chips in a line `width` wide: as many per row as fit at `chipMin`, stretched to fill the row, then the
 * next row, so no two chips overlap however many there are. The label sits before the first row, or above it when the
 * line is too narrow for both. The rows (and so the height) are counted on `rowsWidth`, the width of the line at the
 * widest view: zooming in only stretches the chips and never moves what is below the line
 */
export function noSprintGrid(width: number, count: number, rowsWidth = width): NoSprintGrid {
  const fit = (lineWidth: number) => {
    const inner = Math.max(0, lineWidth - 2 * NO_SPRINT.pad);
    const beside = inner - NO_SPRINT.label - NO_SPRINT.gap;
    return { inner, beside };
  };
  const counted = fit(rowsWidth);
  const labelRow = count > 0 && counted.beside < NO_SPRINT.chipMin;
  const countedAvail = labelRow ? counted.inner : counted.beside;
  const perRow = Math.max(
    1,
    Math.floor((countedAvail + NO_SPRINT.gap) / (NO_SPRINT.chipMin + NO_SPRINT.gap)),
  );
  const drawn = fit(width);
  const left = labelRow ? NO_SPRINT.pad : NO_SPRINT.pad + NO_SPRINT.label + NO_SPRINT.gap;
  const avail = Math.max(0, labelRow ? drawn.inner : drawn.beside);
  const chipW = Math.max(0, (avail - (perRow - 1) * NO_SPRINT.gap) / perRow);
  const top = labelRow ? NO_SPRINT.row : 0;
  const cells = Array.from({ length: count }, (_, index) => ({
    x: left + (index % perRow) * (chipW + NO_SPRINT.gap),
    y: top + Math.floor(index / perRow) * NO_SPRINT.row,
    w: chipW,
  }));
  const rows = Math.max(1, Math.ceil(count / perRow));
  return { h: top + rows * NO_SPRINT.row, labelRow, cells };
}
