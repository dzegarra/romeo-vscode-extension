import { describe, expect, it } from "vitest";
import { buildCadences } from "../planner/cadences";
import { parseDay, type Day } from "../planner/dates";
import type { TeamSprint } from "../planner/release";
import { cadenceSlots } from "../planner/slots";
import {
  buildSprintRows,
  rowSprintsFor,
  rowsOfCadences,
  type SprintCellSprint,
} from "./sprintRows";

const d = (iso: string): Day => parseDay(iso) as Day;
const sp = (team: string, name: string, start: string, end: string): TeamSprint => ({
  team,
  path: `P\\${name}`,
  name,
  start: d(start),
  end: d(end),
});
const a1 = sp("A", "A Sprint 1", "2026-01-05", "2026-01-16");
const a2 = sp("A", "A Sprint 2", "2026-01-19", "2026-01-30");
const b1 = sp("B", "B Sprint 1", "2026-01-05", "2026-01-16");
const b2 = sp("B", "B Sprint 2", "2026-01-19", "2026-01-30");
const c1 = sp("C", "C Sprint 7", "2026-01-05", "2026-01-23");
const order = ["A", "B", "C"];
const end = d("2026-02-27");
const cells = (lane: readonly unknown[]): SprintCellSprint[] =>
  lane.filter((c): c is SprintCellSprint => (c as { kind: string }).kind === "sprint");

describe("buildSprintRows", () => {
  const rows = buildSprintRows({
    sprints: [a1, a2, b1, b2, c1],
    teamOrder: order,
    projectUntil: end,
    today: d("2026-01-20"),
  });

  it("comes out as the Release planner's cadences and slots", () => {
    const cads = buildCadences([a1, a2, b1, b2, c1], order, end);
    expect(rows.map((r) => r.teams)).toEqual(cads.map((c) => c.teams));
    rows.forEach((row, i) => {
      const { slots, gaps } = cadenceSlots(cads[i]?.sprints ?? []);
      expect(row.lanes).toHaveLength(1);
      expect(cells(row.lanes[0] ?? []).map((c) => [c.from, c.to, c.label, c.projected])).toEqual(
        slots.map((s) => [s.from, s.to, s.sprint.label, s.projected]),
      );
      const gapCells = (row.lanes[0] ?? []).filter((c) => c.kind === "gap");
      expect(gapCells.map((g) => [g.from, g.to])).toEqual(gaps.map((g) => [g.from, g.to]));
    });
  });
  it("fills the cell: short name, dates, paths, current, working days", () => {
    const first = cells(rows[0]?.lanes[0] ?? [])[0];
    expect(first).toMatchObject({
      label: "Sprint 1",
      short: "S1",
      start: d("2026-01-05"),
      end: d("2026-01-16"),
      names: ["A Sprint 1", "B Sprint 1"],
      paths: ["P\\A Sprint 1", "P\\B Sprint 1"],
      projected: false,
      current: false,
      workingDays: 10,
    });
    const second = cells(rows[0]?.lanes[0] ?? [])[1];
    expect(second?.current).toBe(true);
    expect(cells(rows[0]?.lanes[0] ?? [])[2]).toMatchObject({ projected: true, paths: [] });
  });
  it("no projection without projectUntil", () => {
    const r = buildSprintRows({ sprints: [a1, a2], teamOrder: ["A"] });
    expect(cells(r[0]?.lanes[0] ?? [])).toHaveLength(2);
  });
  it("exactEnds ends a sprint on its last day", () => {
    const r = buildSprintRows({ sprints: [a1, a2], teamOrder: ["A"], exactEnds: true });
    const [c1c] = cells(r[0]?.lanes[0] ?? []);
    expect(c1c?.to).toBe(d("2026-01-17"));
    // The weekend between back-to-back sprints stays blank: no gap, as without exactEnds.
    expect(r[0]?.lanes[0]?.some((c) => c.kind === "gap")).toBe(false);
  });
  it("exactEnds draws the gaps the non-exact row has, from the slot end", () => {
    const x1 = sp("A", "Sprint 1", "2026-01-05", "2026-01-16");
    const x2 = sp("A", "Sprint 2", "2026-01-26", "2026-02-06");
    const gap = (exactEnds: boolean) =>
      buildSprintRows({ sprints: [x1, x2], teamOrder: ["A"], exactEnds })[0]?.lanes[0]?.find(
        (c) => c.kind === "gap",
      );
    expect(gap(true)).toEqual({ kind: "gap", from: d("2026-01-19"), to: d("2026-01-26") });
    expect(gap(true)).toEqual(gap(false));
  });
  it("merge: false stacks same-date sprints", () => {
    const r = buildSprintRows({ sprints: [a1, b1], teamOrder: ["A", "B"], merge: false });
    expect(r).toHaveLength(1);
    expect(r[0]?.lanes).toHaveLength(2);
    expect(cells(r[0]?.lanes[0] ?? [])[0]?.paths).toEqual(["P\\A Sprint 1"]);
    expect(cells(r[0]?.lanes[1] ?? [])[0]?.paths).toEqual(["P\\B Sprint 1"]);
  });
  it("overlaps: stack puts an overlapping sprint in another lane instead of trimming", () => {
    const x1 = sp("A", "Sprint 1", "2026-01-05", "2026-01-16");
    const x2 = sp("A", "Sprint 2", "2026-01-12", "2026-01-23");
    const x3 = sp("A", "Sprint 3", "2026-01-26", "2026-02-06");
    const r = buildSprintRows({ sprints: [x1, x2, x3], teamOrder: ["A"], overlaps: "stack" });
    expect(r[0]?.lanes).toHaveLength(2);
    expect(cells(r[0]?.lanes[0] ?? []).map((c) => c.label)).toEqual(["Sprint 1", "Sprint 3"]);
    expect(cells(r[0]?.lanes[1] ?? []).map((c) => [c.label, c.start])).toEqual([
      ["Sprint 2", d("2026-01-12")],
    ]);
    const trimmed = buildSprintRows({ sprints: [x1, x2, x3], teamOrder: ["A"] });
    expect(trimmed[0]?.lanes).toHaveLength(1);
    expect(cells(trimmed[0]?.lanes[0] ?? [])[1]?.start).toBe(d("2026-01-17"));
  });
  it("sprints with no team form their own row", () => {
    const r = buildSprintRows({
      sprints: [a1, sp("", "Sprint 9", "2026-01-05", "2026-01-16")],
      teamOrder: ["A"],
    });
    expect(r.map((x) => x.teams)).toEqual([["A"], []]);
    expect(new Set(r.map((x) => x.key)).size).toBe(2);
  });
  it("uses the team's working days", () => {
    const r = buildSprintRows({
      sprints: [a1],
      teamOrder: ["A"],
      workingDays: () => ["monday", "tuesday", "wednesday", "thursday"],
    });
    expect(cells(r[0]?.lanes[0] ?? [])[0]?.workingDays).toBe(8);
  });
});

describe("rowSprintsFor", () => {
  it("returns the sprint cells of the team's row", () => {
    const rows = buildSprintRows({ sprints: [a1, a2, c1], teamOrder: order });
    expect(rowSprintsFor(rows, "A").map((c) => c.label)).toEqual(["A Sprint 1", "A Sprint 2"]);
    expect(rowSprintsFor(rows, "C")).toHaveLength(1);
    expect(rowSprintsFor(rows, "Z")).toEqual([]);
  });
});

describe("rowsOfCadences", () => {
  it("gives the rows buildSprintRows gives for the same cadences", () => {
    const sprints = [a1, a2, b1, b2, c1];
    const today = d("2026-01-20");
    for (const exactEnds of [false, true]) {
      const built = buildSprintRows({
        sprints,
        teamOrder: order,
        projectUntil: end,
        today,
        exactEnds,
      });
      const cads = buildCadences(sprints, order, end);
      expect(rowsOfCadences(cads, { today, exactEnds })).toEqual(built);
    }
  });
});
