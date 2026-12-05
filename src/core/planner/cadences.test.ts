import { describe, expect, it } from "vitest";
import { buildCadences, teamSprintsInOrder } from "./cadences";
import { parseDay } from "./dates";
import type { TeamSprint } from "./release";

const d = (iso: string): number => parseDay(iso) as number;
const sp = (team: string, name: string, start: string, end: string): TeamSprint => ({
  team,
  path: `P\\${name}`,
  name,
  start: d(start),
  end: d(end),
});

// Teams A and B: two weeks, same dates; C: three weeks.
const a1 = sp("A", "A Sprint 1", "2026-01-05", "2026-01-16");
const a2 = sp("A", "A Sprint 2", "2026-01-19", "2026-01-30");
const b1 = sp("B", "B Sprint 1", "2026-01-05", "2026-01-16");
const b2 = sp("B", "B Sprint 2", "2026-01-19", "2026-01-30");
const c1 = sp("C", "C Sprint 7", "2026-01-05", "2026-01-23");

describe("teamSprintsInOrder", () => {
  it("sorts and starts an overlapping sprint where the earlier one ends", () => {
    const out = teamSprintsInOrder([
      sp("A", "S2", "2026-01-14", "2026-01-30"),
      sp("A", "S1", "2026-01-05", "2026-01-16"),
    ]);
    expect(out.map((s) => [s.name, s.start])).toEqual([
      ["S1", d("2026-01-05")],
      ["S2", d("2026-01-17")],
    ]);
  });
  it("drops a sprint inside the earlier one", () => {
    expect(
      teamSprintsInOrder([
        sp("A", "S1", "2026-01-05", "2026-01-30"),
        sp("A", "S2", "2026-01-12", "2026-01-16"),
      ]),
    ).toHaveLength(1);
  });
});

describe("buildCadences", () => {
  const order = ["A", "B", "C"];
  const end = d("2026-02-27");
  const got = buildCadences([a1, a2, b1, b2, c1], order, end);

  it("equal dates share a row, the first team's row first", () => {
    expect(got).toHaveLength(2);
    expect(got[0]?.teams).toEqual(["A", "B"]);
    expect(got[1]?.teams).toEqual(["C"]);
  });
  it("merges the header names, keeps every name for the tooltip", () => {
    const first = got[0]?.sprints[0];
    expect(first?.label).toBe("Sprint 1");
    expect(first?.names).toEqual(["A Sprint 1", "B Sprint 1"]);
    expect(first?.members).toHaveLength(2);
    expect(got[1]?.sprints[0]).toMatchObject({ label: "C Sprint 7", start: d("2026-01-05") });
    expect(got[1]?.sprints[0]?.names).toBeUndefined();
  });
  it("projects sprints of the same length to the release end", () => {
    // the period of A and B is 14 days: the weekend gap is kept
    const proj = got[0]?.sprints.filter((s) => s.projected) ?? [];
    expect(proj.map((s) => [s.start, s.end, s.label])).toEqual([
      [d("2026-02-02"), d("2026-02-13"), "Sprint 3"],
      [d("2026-02-16"), d("2026-02-27"), "Sprint 4"],
    ]);
    expect(proj.every((s) => s.members.length === 0)).toBe(true);
    // C: one sprint of 19 days, so the period is its length
    expect(got[1]?.sprints.filter((s) => s.projected).map((s) => s.start)).toEqual([
      d("2026-01-24"),
      d("2026-02-12"),
    ]);
  });
  it("no projection when the release already ends in the last sprint", () => {
    const only = buildCadences([a1, a2], ["A"], d("2026-01-30"));
    expect(only[0]?.sprints).toHaveLength(2);
  });
  it("teams that match only partly are separate rows", () => {
    const b2late = sp("B", "B Sprint 2", "2026-01-20", "2026-01-30");
    expect(buildCadences([a1, a2, b1, b2late], ["A", "B"], d("2026-01-30"))).toHaveLength(2);
  });
  it("a team with no sprints has no row; undated ones never get here", () => {
    const r = buildCadences([a1], ["Z", "A"], d("2026-01-16"));
    expect(r.map((c) => c.teams)).toEqual([["A"]]);
  });
  it("an overlapping sprint is drawn from the end of the earlier one", () => {
    const over = sp("A", "A Sprint 2", "2026-01-14", "2026-01-30");
    const r = buildCadences([a1, over], ["A"], d("2026-01-30"));
    expect(r[0]?.sprints[1]).toMatchObject({ start: d("2026-01-17"), end: d("2026-01-30") });
  });
  it("a name without a number gives projected sprints no label", () => {
    const r = buildCadences([sp("A", "Alpha", "2026-01-05", "2026-01-16")], ["A"], d("2026-01-30"));
    expect(r[0]?.sprints.at(-1)).toMatchObject({ projected: true, label: "" });
  });
});
