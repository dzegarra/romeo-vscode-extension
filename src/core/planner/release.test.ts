import { describe, expect, it } from "vitest";
import { parseDay } from "./dates";
import {
  defaultRelease,
  releaseNodes,
  releaseRange,
  sprintsInRelease,
  toIterationTree,
  toTeamSprints,
  type IterationNode,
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
  it("node: any depth, not the node itself", () => {
    const got = sprintsInRelease({ kind: "node", path: "p\\r1" }, sprints);
    expect(got.map((s) => s.name)).toEqual(["S1", "S2", "B1"]);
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

describe("release-long teams (060 FR-001, FR-004)", () => {
  const release = { kind: "node", path: "P\\R1" } as const;
  const own = sp("K", "P\\R1", "2026-01-05", "2026-03-27");
  const scrum = sp("A", "P\\R1\\S1", "2026-01-05", "2026-01-16");

  it("a team with no sprint below the node gets its own sprint on it, marked, team by team", () => {
    const also = sp("A", "p\\r1", "2026-01-05", "2026-03-27");
    expect(sprintsInRelease(release, [own, also, scrum])).toEqual([
      { ...own, wholeRelease: true },
      scrum,
    ]);
  });

  it("no dates on the node: the team has no sprint; a date range does not change", () => {
    const [dateless] = [toTeamSprints("K", [{ id: "1", name: "R1", path: "P\\R1" } as never])];
    expect(sprintsInRelease(release, dateless)).toEqual([]);
    const range = { kind: "range", start: d("2026-01-05"), end: d("2026-01-16") } as const;
    expect(sprintsInRelease(range, [own, scrum])).toEqual([own, scrum]);
  });

  const long = [
    node("P", [
      node("P\\R1", [node("P\\R1\\Sub")], ["2026-01-05", "2026-03-27"]),
      node("P\\Leaf", [], ["2026-01-05", "2026-03-27"]),
    ]),
  ];

  it("offers a dated sprint with iterations below it, and not a leaf", () => {
    const leaf = sp("K", "P\\Leaf", "2026-01-05", "2026-03-27");
    expect(releaseNodes(long, [own, leaf]).map((n) => n.path)).toEqual(["P", "P\\R1"]);
  });

  it("is the default when it is the first team's current sprint, not its parent; the setting wins", () => {
    const input = { tree: long, sprints: [own], firstTeam: "K", today: d("2026-02-02") };
    expect(defaultRelease(input)).toEqual(release);
    expect(defaultRelease({ ...input, setting: "P" })).toEqual({ kind: "node", path: "P" });
  });

  it("a team with a current sprint below it keeps that sprint's parent", () => {
    const sub = sp("A", "P\\R1\\Sub\\S", "2026-01-05", "2026-01-16");
    const all = sp("A", "P\\R1", "2026-01-05", "2026-03-27");
    expect(
      defaultRelease({ tree: long, sprints: [all, sub], firstTeam: "A", today: d("2026-01-07") }),
    ).toEqual({ kind: "node", path: "P\\R1\\Sub" });
  });
});
