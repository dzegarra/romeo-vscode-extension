import { describe, expect, it } from "vitest";
import { parseDay, type Day } from "../../../core/planner/dates.ts";
import type { SprintCellSprint } from "../../../core/board/sprintRows.ts";
import { cellText, daysLeftText } from "./cellText.ts";

const d = (iso: string): Day => parseDay(iso) as Day;
const cell: SprintCellSprint = {
  kind: "sprint",
  from: d("2026-11-30"),
  to: d("2026-12-14"),
  start: d("2026-11-30"),
  end: d("2026-12-11"),
  label: "Sprint 41",
  short: "S41",
  paths: [],
  projected: false,
  current: true,
  workingDays: 10,
};
const left = daysLeftText(6);

describe("cellText", () => {
  it("writes everything when it fits", () => {
    expect(cellText(cell, 400, { tall: false, left })).toEqual({
      name: "Sprint 41",
      range: "Nov 30 – Dec 11",
      left: "6 working days left",
    });
  });
  it("drops the days left, then the dates", () => {
    expect(cellText(cell, 230, { tall: false, left })).toEqual({
      name: "Sprint 41",
      range: "Nov 30 – Dec 11",
    });
    expect(cellText(cell, 100, { tall: false, left })).toEqual({ name: "Sprint 41" });
  });
  it("cuts the dates with an ellipsis rather than dropping them when only the name fits whole", () => {
    expect(cellText(cell, 150, { tall: false })).toEqual({
      name: "Sprint 41",
      range: "Nov 30 – De…",
    });
  });
  it("cuts a long name with an ellipsis", () => {
    expect(cellText(cell, 65, { tall: false })).toEqual({ name: "Sprint 41", cut: true });
  });
  it("shows the short name and the end day when the cut name does not fit", () => {
    expect(cellText(cell, 60, { tall: true })).toEqual({
      short: "S41",
      end: "Dec 11",
      stacked: true,
    });
    expect(cellText(cell, 62, { tall: false })).toEqual({ short: "S41" });
    expect(cellText(cell, 100 - 20 + 0, { tall: false })).toEqual({ name: "Sprint 41" });
    expect(cellText(cell, 40, { tall: false })).toEqual({ short: "S41" });
    expect(cellText(cell, 10, { tall: false })).toEqual({});
  });
  it("says one day left in the singular", () => {
    expect(daysLeftText(1)).toBe("1 working day left");
  });
});
