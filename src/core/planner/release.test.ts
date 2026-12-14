import { describe, expect, it } from "vitest";
import { parseDay } from "./dates";
import {
  defaultRelease,
  nestedSelections,
  releaseNodes,
  releaseRange,
  sprintsInRelease,
  toIterationTree,
  toTeamSprints,
  type IterationNode,
  type Release,
  type TeamSprint,
} from "./release";

const d = (iso: string): number => parseDay(iso) as number;
const sp = (team: string, path: string, start: string, end: string): TeamSprint => ({
  team,
  path,
  name: path.split("\\").at(-1) ?? "",
  start: d(start),
  end: d(end),
});
const node = (
  path: string,
  children: IterationNode[] = [],
  dates?: [string, string],
): IterationNode => ({
  path,
  name: path.split("\\").at(-1) ?? "",
  start: dates ? d(dates[0]) : undefined,
  end: dates ? d(dates[1]) : undefined,
  children,
});

const sprints = [
  sp("A", "P\\R1\\S1", "2026-01-05", "2026-01-16"),
  sp("A", "P\\R1\\S2", "2026-01-19", "2026-01-30"),
  sp("B", "P\\R1\\Sub\\B1", "2026-01-12", "2026-01-23"),
  sp("A", "P\\R2\\S3", "2026-02-02", "2026-02-13"),
];
const tree = [node("P", [node("P\\R1", [node("P\\R1\\Sub")]), node("P\\R2"), node("P\\Empty")])];

describe("toIterationTree", () => {
  it("converts paths and dates", () => {
    const t = toIterationTree({
      name: "P",
      path: "\\P\\Iteration",
      children: [
        {
          name: "S1",
          path: "\\P\\Iteration\\S1",
          attributes: { startDate: "2026-01-04T23:00:00Z", finishDate: "2026-01-16T00:00:00Z" },
        },
      ],
    });
    expect(t.path).toBe("P");
    expect(t.start).toBeUndefined();
    expect(t.children[0]).toMatchObject({
      path: "P\\S1",
      start: d("2026-01-05"),
      end: d("2026-01-16"),
    });
  });
});

describe("toTeamSprints", () => {
  it("drops undated sprints", () => {
    const r = toTeamSprints("A", [
      { id: "1", name: "S1", path: "P\\S1", start: "2026-01-05", finish: "2026-01-16" },
      { id: "2", name: "S2", path: "P\\S2" },
      { id: "3", name: "S3", path: "P\\S3", start: "2026-02-05", finish: "2026-01-16" },
    ]);
    expect(r).toEqual([
      { team: "A", path: "P\\S1", name: "S1", start: d("2026-01-05"), end: d("2026-01-16") },
    ]);
  });
});

describe("sprintsInRelease", () => {
  it("node: any depth", () => {
    const got = sprintsInRelease({ kind: "node", path: "p\\r1" }, sprints);
    expect(got.map((s) => s.name)).toEqual(["S1", "S2", "B1"]);
  });
  it("node: a team's own sprint on the node is in the release (050/FR-002); the menu keeps strictly below", () => {
    const own = [...sprints, sp("UX", "P\\R1", "2026-01-05", "2026-01-30")];
    expect(sprintsInRelease({ kind: "node", path: "p\\r1" }, own).map((s) => s.team)).toEqual([
      "A",
      "A",
      "B",
      "UX",
    ]);
    expect(
      releaseNodes(tree, [sp("UX", "P\\R1", "2026-01-05", "2026-01-30")]).map((n) => n.path),
    ).toEqual(["P"]);
  });
  it("range: overlapping", () => {
    const got = sprintsInRelease(
      { kind: "range", start: d("2026-01-30"), end: d("2026-02-02") },
      sprints,
    );
    expect(got.map((s) => s.name)).toEqual(["S2", "S3"]);
  });
});

describe("releaseRange", () => {
  it("node: the span of its sprints", () => {
    expect(releaseRange({ kind: "node", path: "P\\R1" }, sprints, tree)).toEqual({
      start: d("2026-01-05"),
      end: d("2026-01-30"),
    });
  });
  it("node dates widen it", () => {
    const t = [node("P", [node("P\\R1", [], ["2026-01-01", "2026-02-06"])])];
    expect(releaseRange({ kind: "node", path: "P\\R1" }, sprints, t)).toEqual({
      start: d("2026-01-01"),
      end: d("2026-02-06"),
    });
  });
  it("a node without sprints or dates has none; a range is itself", () => {
    expect(releaseRange({ kind: "node", path: "P\\Empty" }, sprints, tree)).toBeUndefined();
    expect(releaseRange({ kind: "range", start: 5, end: 9 }, [])).toEqual({ start: 5, end: 9 });
  });
});

describe("releaseNodes", () => {
  it("lists the nodes that hold sprints, with their depth", () => {
    expect(releaseNodes(tree, sprints)).toEqual([
      { path: "P", name: "P", depth: 0 },
      { path: "P\\R1", name: "R1", depth: 1 },
      { path: "P\\R1\\Sub", name: "Sub", depth: 2 },
      { path: "P\\R2", name: "R2", depth: 1 },
    ]);
  });
});

describe("defaultRelease", () => {
  const base = { tree, sprints, firstTeam: "A" };
  it("the setting wins", () => {
    expect(defaultRelease({ ...base, setting: "p\\r2", today: d("2026-01-06") })).toEqual({
      kind: "node",
      path: "P\\R2",
    });
  });
  it("an unknown setting is ignored: the node of the current sprint", () => {
    expect(defaultRelease({ ...base, setting: "P\\Gone", today: d("2026-01-06") })).toEqual({
      kind: "node",
      path: "P\\R1",
    });
  });
  it("no current sprint: the node of the last one", () => {
    expect(defaultRelease({ ...base, today: d("2026-06-01") })).toEqual({
      kind: "node",
      path: "P\\R2",
    });
  });
  it("nothing to pick", () => {
    expect(defaultRelease({ ...base, firstTeam: "Z", today: d("2026-01-06") })).toBeUndefined();
    expect(defaultRelease({ tree: [], sprints: [], today: 0 })).toBeUndefined();
  });
});

describe("nestedSelections", () => {
  const a = sp("T", "P\\MVP R3", "2026-01-05", "2026-03-27");
  const b = sp("T", "P\\MVP R3\\Sprint 127", "2026-01-05", "2026-01-16");

  it("reports the node and a child of it", () => {
    expect(nestedSelections("T", [a, b])).toEqual([
      { team: "T", outer: "P\\MVP R3", inner: "P\\MVP R3\\Sprint 127" },
    ]);
  });

  it("ignores siblings, another team's sprints and a prefix that is not a path boundary", () => {
    const sib = sp("T", "P\\MVP R3\\Sprint 128", "2026-01-19", "2026-01-30");
    const pre = sp("T", "P\\MVP R30", "2026-02-02", "2026-02-13");
    expect(nestedSelections("T", [b, sib, pre])).toEqual([]);
    expect(nestedSelections("U", [a, b])).toEqual([]);
  });

  it("does not see a nesting outside the sprints it is given (Story 3 scenario 3)", () => {
    const r2 = sp("T", "P\\R2", "2026-06-01", "2026-06-12");
    const r2s = sp("T", "P\\R2\\S1", "2026-06-01", "2026-06-12");
    const release: Release = { kind: "node", path: "P\\MVP R3" };
    const all = [a, b, r2, r2s];
    expect(nestedSelections("T", sprintsInRelease(release, all))).toHaveLength(1);
    expect(nestedSelections("T", sprintsInRelease({ kind: "node", path: "P\\R1" }, all))).toEqual(
      [],
    );
  });
});
