import { describe, expect, it } from "vitest";
import { buildCadences, nextLabel, teamOverlaps, teamSprintsInOrder } from "./cadences";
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

describe("teamSprintsInOrder is independent of the input order", () => {
  const permutations = <T>(xs: readonly T[]): T[][] =>
    xs.length <= 1
      ? [[...xs]]
      : xs.flatMap((x, i) =>
          permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]),
        );
  const summary = (list: TeamSprint[]): string[] =>
    teamSprintsInOrder(list).map((s) => `${s.path}@${s.start}..${s.end}`);
  const sameForAll = (list: TeamSprint[]): string[] => {
    const [first, ...rest] = permutations(list).map(summary);
    for (const r of rest) expect(r).toEqual(first);
    return first ?? [];
  };

  it("same dates: the path decides, case-insensitively", () => {
    const out = sameForAll([
      sp("A", "b", "2026-01-05", "2026-01-16"),
      sp("A", "A", "2026-01-05", "2026-01-16"),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toContain("P\\A@");
  });
  it("partial overlap", () => {
    expect(
      sameForAll([
        sp("A", "S1", "2026-01-05", "2026-01-16"),
        sp("A", "S2", "2026-01-12", "2026-01-23"),
        sp("A", "S3", "2026-01-12", "2026-01-20"),
      ]),
    ).toHaveLength(3);
  });
  it("inside another", () => {
    expect(
      sameForAll([
        sp("A", "S1", "2026-01-05", "2026-01-30"),
        sp("A", "S2", "2026-01-12", "2026-01-16"),
        sp("A", "S3", "2026-01-31", "2026-02-13"),
      ]),
    ).toHaveLength(2);
  });
  it("three equal", () => {
    expect(
      sameForAll([
        sp("A", "x", "2026-01-05", "2026-01-16"),
        sp("A", "Y", "2026-01-05", "2026-01-16"),
        sp("A", "z", "2026-01-05", "2026-01-16"),
      ]),
    ).toHaveLength(1);
  });
  it("four sprints", () => {
    sameForAll([
      sp("A", "S1", "2026-01-05", "2026-01-16"),
      sp("A", "S2", "2026-01-05", "2026-01-16"),
      sp("A", "S3", "2026-01-12", "2026-01-23"),
      sp("A", "S4", "2026-01-19", "2026-01-30"),
    ]);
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
  it("a sprint missing between two created ones is projected, and the period stays", () => {
    const a4 = sp("A", "A Sprint 4", "2026-02-16", "2026-02-27");
    const row = buildCadences([a1, a2, a4], ["A"], d("2026-03-13"))[0]?.sprints;
    expect(row?.map((s) => [s.start, s.label, !!s.projected])).toEqual([
      [d("2026-01-05"), "A Sprint 1", false],
      [d("2026-01-19"), "A Sprint 2", false],
      [d("2026-02-02"), "A Sprint 3", true],
      [d("2026-02-16"), "A Sprint 4", false],
      [d("2026-03-02"), "A Sprint 5", true],
    ]);
    // Only two, one missing: the period is shared out.
    const two = buildCadences([a2, a4], ["A"], d("2026-03-13"))[0]?.sprints;
    expect(two?.map((s) => s.start)).toEqual(row?.slice(1).map((s) => s.start));
  });
  it("a break between consecutive numbers, or a number skipped with no room, stays as it is", () => {
    const late = sp("A", "A Sprint 3", "2026-02-16", "2026-02-27");
    expect(buildCadences([a1, a2, late], ["A"], d("2026-02-27"))[0]?.sprints).toHaveLength(3);
    const skip = sp("A", "A Sprint 4", "2026-02-02", "2026-02-13");
    expect(buildCadences([a1, a2, skip], ["A"], d("2026-02-13"))[0]?.sprints).toHaveLength(3);
  });
  it("without numbers, the room for a whole sprint says one is missing", () => {
    const x = sp("A", "Alpha", "2026-01-05", "2026-01-16");
    const y = sp("A", "Gamma", "2026-02-02", "2026-02-13");
    expect(
      buildCadences([x, y], ["A"], d("2026-02-13"))[0]?.sprints.map((s) => [s.start, s.label]),
    ).toEqual([
      [d("2026-01-05"), "Alpha"],
      [d("2026-01-19"), ""],
      [d("2026-02-02"), "Gamma"],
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

describe("unique sprint labels (046/FR-004)", () => {
  const sp = (team: string, path: string, name: string): TeamSprint => ({
    team,
    path,
    name,
    start: 10,
    end: 20,
  });
  it("labels same-named sprints of different paths by their path end", () => {
    const [c] = buildCadences(
      [sp("A", "P\\R1\\Sprint 6", "Sprint 6"), sp("B", "P\\R2\\Sprint 6", "Sprint 6")],
      ["A", "B"],
      30,
    );
    expect(c?.sprints[0]?.names).toEqual(["R1 / Sprint 6", "R2 / Sprint 6"]);
  });
  it("keeps the plain name with no collision", () => {
    const cs = buildCadences([sp("A", "P\\R1\\Sprint 6", "Sprint 6")], ["A"], 30);
    expect(cs[0]?.sprints[0]?.label).toBe("Sprint 6");
  });
});

describe("teamOverlaps", () => {
  it("reports same dates", () => {
    const x = sp("A", "X", "2026-01-05", "2026-01-16");
    const y = sp("A", "Y", "2026-01-05", "2026-01-16");
    expect(teamOverlaps("A", [y, x])).toEqual([
      { team: "A", kind: "same", kept: x.path, others: [y.path], from: x.start, to: x.end },
    ]);
  });
  it("reports a partial overlap", () => {
    const x = sp("A", "X", "2026-01-05", "2026-01-16");
    const y = sp("A", "Y", "2026-01-14", "2026-01-30");
    expect(teamOverlaps("A", [x, y])).toEqual([
      {
        team: "A",
        kind: "partial",
        kept: x.path,
        others: [y.path],
        from: d("2026-01-14"),
        to: d("2026-01-16"),
      },
    ]);
  });
  it("reports a sprint inside another", () => {
    const x = sp("A", "X", "2026-01-05", "2026-01-30");
    const y = sp("A", "Y", "2026-01-12", "2026-01-16");
    const [o] = teamOverlaps("A", [x, y]);
    expect(o).toMatchObject({ kind: "inside", from: d("2026-01-12"), to: d("2026-01-16") });
  });
  it("reports a chain of partial overlaps against the sprint drawn there", () => {
    const a = sp("A", "A", "2026-01-01", "2026-01-10");
    const b = sp("A", "B", "2026-01-05", "2026-01-15");
    const c = sp("A", "C", "2026-01-12", "2026-01-20");
    expect(teamOverlaps("A", [c, a, b]).map((o) => [o.kept, o.others, o.from, o.to])).toEqual([
      [a.path, [b.path], d("2026-01-05"), d("2026-01-10")],
      [b.path, [c.path], d("2026-01-12"), d("2026-01-15")],
    ]);
  });
  it("folds three equal sprints into one entry", () => {
    const list = ["X", "Y", "Z"].map((n) => sp("A", n, "2026-01-05", "2026-01-16"));
    const out = teamOverlaps("A", list);
    expect(out).toHaveLength(1);
    expect(out[0]?.kept).toBe("P\\X");
    expect(out[0]?.others).toEqual(["P\\Y", "P\\Z"]);
  });
  it("ignores undated sprints", () => {
    const x = sp("A", "X", "2026-01-05", "2026-01-16");
    const u = { ...sp("A", "U", "2026-01-05", "2026-01-16"), end: d("2026-01-04") };
    expect(teamOverlaps("A", [x, u])).toEqual([]);
  });
  it("reports nothing without overlap, nor for adjacent days", () => {
    const x = sp("A", "X", "2026-01-05", "2026-01-16");
    const y = sp("A", "Y", "2026-01-17", "2026-01-30");
    expect(teamOverlaps("A", [x, y])).toEqual([]);
  });
  it("does not depend on the input order", () => {
    const list = [
      sp("A", "X", "2026-01-05", "2026-01-16"),
      sp("A", "Y", "2026-01-14", "2026-01-30"),
      sp("A", "Z", "2026-01-05", "2026-01-16"),
    ];
    expect(teamOverlaps("A", [...list].reverse())).toEqual(teamOverlaps("A", list));
  });
  it("looks at one team only", () => {
    const x = sp("A", "X", "2026-01-05", "2026-01-16");
    const y = sp("B", "Y", "2026-01-05", "2026-01-16");
    expect(teamOverlaps("A", [x, y])).toEqual([]);
  });
});

describe("release-long sprint (060 FR-003)", () => {
  it("no projected sprint follows it", () => {
    const long = { ...sp("K", "R 1", "2026-01-05", "2026-01-16"), wholeRelease: true as const };
    const [cadence] = buildCadences([long], ["K"], d("2026-03-27"));
    expect(cadence?.sprints).toHaveLength(1);
    expect(cadence?.sprints[0]?.members[0]?.wholeRelease).toBe(true);
  });
});

describe("nextLabel", () => {
  it("raises the final number, keeping leading zeros", () => {
    expect(nextLabel("Sprint 007", 1)).toBe("Sprint 008");
    expect(nextLabel("Sprint 09", 1)).toBe("Sprint 10");
    expect(nextLabel("2026.05", 2)).toBe("2026.07");
    expect(nextLabel("March A", 1)).toBe("");
  });
});
