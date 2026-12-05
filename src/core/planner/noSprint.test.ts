import { describe, expect, it } from "vitest";
import { NO_SPRINT, noSprintGrid } from "./noSprint";

const overlaps = (
  a: { x: number; y: number; w: number },
  b: { x: number; y: number; w: number },
): boolean => a.y === b.y && a.x < b.x + b.w && b.x < a.x + a.w;

describe("noSprintGrid (PLANNER-51)", () => {
  it("keeps one row when the PBIs fit beside the label", () => {
    const grid = noSprintGrid(600, 2);
    expect(grid.labelRow).toBe(false);
    expect(grid.h).toBe(NO_SPRINT.row);
    expect(grid.cells.map((cell) => cell.y)).toEqual([0, 0]);
    expect(grid.cells[0]?.x).toBe(NO_SPRINT.pad + NO_SPRINT.label + NO_SPRINT.gap);
  });

  it("wraps into rows of chips that never overlap and stay inside the line", () => {
    const width = 420;
    const grid = noSprintGrid(width, 9);
    const perRow = grid.cells.filter((cell) => cell.y === 0).length;
    expect(perRow).toBeGreaterThan(1);
    expect(grid.h).toBe(Math.ceil(9 / perRow) * NO_SPRINT.row);
    for (const cell of grid.cells) {
      expect(cell.w).toBeGreaterThanOrEqual(NO_SPRINT.chipMin);
      expect(cell.x + cell.w).toBeLessThanOrEqual(width - NO_SPRINT.pad + 0.001);
    }
    grid.cells.forEach((a, i) => {
      grid.cells.slice(i + 1).forEach((b) => {
        expect(overlaps(a, b)).toBe(false);
      });
    });
  });

  it("puts the label on its own row when the line is too narrow for the label and a chip", () => {
    const grid = noSprintGrid(180, 3);
    expect(grid.labelRow).toBe(true);
    expect(grid.cells.map((cell) => [cell.x, cell.y])).toEqual([
      [NO_SPRINT.pad, NO_SPRINT.row],
      [NO_SPRINT.pad, 2 * NO_SPRINT.row],
      [NO_SPRINT.pad, 3 * NO_SPRINT.row],
    ]);
    expect(grid.h).toBe(4 * NO_SPRINT.row);
  });

  it("is one row with no chips when there is nothing to show", () => {
    expect(noSprintGrid(100, 0)).toEqual({ h: NO_SPRINT.row, labelRow: false, cells: [] });
  });

  it("counts the rows at the widest view: a wider line only stretches the chips", () => {
    const narrow = noSprintGrid(296, 5);
    const zoomed = noSprintGrid(616, 5, 296);
    expect(zoomed.h).toBe(narrow.h);
    expect(zoomed.labelRow).toBe(narrow.labelRow);
    expect(zoomed.cells.map((cell) => cell.y)).toEqual(narrow.cells.map((cell) => cell.y));
    expect(zoomed.cells[0]?.w ?? 0).toBeGreaterThan(narrow.cells[0]?.w ?? 0);
    expect((zoomed.cells[0]?.x ?? 0) + (zoomed.cells[0]?.w ?? 0)).toBeLessThanOrEqual(
      616 - NO_SPRINT.pad + 0.001,
    );
  });
});
