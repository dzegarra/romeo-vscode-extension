import { describe, expect, it } from "vitest";
import type { IterationNode } from "../answers";
import { compareIterations, hidePast, iterationRows } from "./iterations";
import { structureFixture } from "./structureFixture";
import type { TeamInput } from "./teams";

const TODAY = "2026-11-14";
const rowOf = (rows: ReturnType<typeof iterationRows>["rows"], name: string) =>
  rows.find((r) => r.name === name)!;

describe("iterationRows on the scrum project", () => {
  const { tree, teams } = structureFixture("scrum");
  const { rows, unknownSprints } = iterationRows(tree, teams, TODAY);

  it("orders siblings by start date then name, keeps depth and the date part of the dates", () => {
    expect(rows.map((r) => [r.depth, r.name])).toEqual([
      [0, "My Scrum project"],
      [1, "Sprint 1"],
      [1, "Sprint 2"],
      [1, "Sprint 3"],
      [1, "Sprint 4"],
      [1, "Sprint 5"],
      [1, "Release 1"],
      [2, "B Sprint 1"],
      [2, "C Sprint 1"],
      [2, "C Sprint 2"],
      [2, "C Sprint 3"],
      [2, "C Sprint 4"],
    ]);
    expect(rowOf(rows, "Sprint 1")).toMatchObject({
      start: "2026-10-21",
      finish: "2026-11-03",
      past: true,
    });
    expect(rowOf(rows, "Release 1").hasChildren).toBe(true);
    expect(rowOf(rows, "Release 1").start).toBeUndefined();
    expect(rows[0]!.key).toBe("my scrum project");
    expect(rowOf(rows, "B Sprint 1").key).toBe("my scrum project\\release 1\\b sprint 1");
  });

  it("marks selected and current by the team's sprints, nested sprints included", () => {
    expect(rowOf(rows, "Sprint 3").marks["team-b"]).toEqual(["selected", "current"]);
    expect(rowOf(rows, "B Sprint 1").marks["team-b"]).toEqual(["selected"]);
    expect(rowOf(rows, "C Sprint 1").marks["team-c"]).toEqual(["selected", "current"]);
    expect(rowOf(rows, "C Sprint 2").marks["team-c"]).toEqual(["selected"]);
    expect(rowOf(rows, "Sprint 4").marks["team-c"]).toBeUndefined();
  });

  it("marks the backlog iteration on the root and gives no default mark with a macro", () => {
    expect(rows[0]!.marks["team-b"]).toEqual(["backlog"]);
    expect(rowOf(rows, "C Sprint 1").marks["team-c"]).not.toContain("default");
    expect(rowOf(rows, "Sprint 3").marks["my-scrum-project-team"]).toEqual(["selected", "current"]);
  });

  it("hints 'No team' on a dated node no team follows, never on a node without dates", () => {
    expect(rowOf(rows, "Sprint 5").hint).toBeUndefined();
    expect(rowOf(rows, "Release 1").hint).toBeUndefined();
    expect(rows[0]!.hint).toBeUndefined();
    expect(unknownSprints).toEqual({});
  });
});

describe("iterationRows hints and unknown sprints", () => {
  const { tree, teams } = structureFixture("scrum");

  it("hints 'No team' on a followed-by-nobody dated node", () => {
    const some = teams.filter((t) => t.id !== "team-c");
    const { rows } = iterationRows(tree, some, TODAY);
    expect(rowOf(rows, "C Sprint 3").hint).toEqual({ kind: "noTeam" });
    expect(rowOf(rows, "Sprint 3").hint).toBeUndefined();
  });

  it("shows no all-team hint while a team's reads failed (FR-011)", () => {
    const broken: TeamInput[] = [
      ...teams.filter((t) => t.id !== "team-c"),
      { id: "team-c", name: "Team C", yours: false, reads: { ok: false, reason: "boom" } },
    ];
    const { rows } = iterationRows(tree, broken, TODAY);
    expect(rows.every((r) => r.hint === undefined)).toBe(true);
    expect(rowOf(rows, "Sprint 3").marks["team-b"]).toContain("selected");
    expect(rows.every((r) => r.marks["team-c"] === undefined)).toBe(true);
  });

  it("lists a team's sprint missing from the tree", () => {
    const [first, ...rest] = teams;
    const r = first!.reads as Extract<TeamInput["reads"], { ok: true }>;
    const withGhost: TeamInput = {
      ...first!,
      reads: {
        ...r,
        iterations: [
          ...r.iterations,
          {
            id: "11111111-1111-1111-1111-111111111111",
            name: "Deleted sprint",
            path: "My Scrum project\\Deleted sprint",
            attributes: { timeFrame: "future" },
          },
        ],
      },
    };
    const { unknownSprints } = iterationRows(tree, [withGhost, ...rest], TODAY);
    expect(unknownSprints).toEqual({ [first!.id]: ["Deleted sprint"] });
  });

  it("matches a sprint by path key when the identifier is not in the tree", () => {
    const [first] = teams;
    const r = first!.reads as Extract<TeamInput["reads"], { ok: true }>;
    const t: TeamInput = {
      ...first!,
      reads: {
        ...r,
        iterations: [
          {
            id: "11111111-1111-1111-1111-111111111111",
            name: "B Sprint 1",
            path: "My Scrum project\\Release 1\\B Sprint 1",
            attributes: {},
          },
        ],
      },
    };
    const { rows, unknownSprints } = iterationRows(tree, [t], TODAY);
    expect(rowOf(rows, "B Sprint 1").marks[t.id]).toEqual(["selected"]);
    expect(unknownSprints).toEqual({});
  });

  it("marks the default iteration when the team has no macro", () => {
    const [first] = teams;
    const r = first!.reads as Extract<TeamInput["reads"], { ok: true }>;
    const { defaultIterationMacro: _m, ...settings } = r.settings;
    const t: TeamInput = { ...first!, reads: { ...r, settings, iterations: [] } };
    const { rows } = iterationRows(tree, [t], TODAY);
    expect(rowOf(rows, "Sprint 3").marks[t.id]).toEqual(["default"]);
  });
});

describe("iterationRows on the other projects", () => {
  it("does not mark a node without dates as past and keeps its marks (agile)", () => {
    const { tree, teams } = structureFixture("agile");
    const { rows } = iterationRows(tree, teams, TODAY);
    const undated = rowOf(rows, "Iteration Undated");
    expect(undated.past).toBeUndefined();
    expect(undated.hint).toBeUndefined();
    expect(undated.marks["team-e"]).toEqual(["selected", "current"]);
  });

  it("handles a team not set up (agile team-e, basic gap-team): its sprints still mark", () => {
    const basic = structureFixture("basic");
    const { rows } = iterationRows(basic.tree, basic.teams, TODAY);
    expect(rowOf(rows, "Gap A").marks["gap-team"]).toEqual(["selected"]);
    expect(rowOf(rows, "Gap B").marks["gap-team"]).toEqual(["selected", "current"]);
    expect(rowOf(rows, "Gap B").marks["future-team"]).toEqual(["selected", "current"]);
  });

  it("marks every sprint the server calls current when sprints overlap (API-TEAM-12)", () => {
    const { tree, teams } = structureFixture("cmmi");
    const [team] = teams;
    const r = team!.reads as Extract<TeamInput["reads"], { ok: true }>;
    const both: TeamInput = {
      ...team!,
      reads: {
        ...r,
        iterations: r.iterations.map((i) => ({
          ...i,
          attributes: {
            ...i.attributes,
            timeFrame: i.name === "Iteration 0" ? "future" : "current",
          },
        })),
      },
    };
    const { rows } = iterationRows(tree, [both], TODAY);
    expect(rowOf(rows, "Iteration 1").marks[both.id]).toContain("current");
    expect(rowOf(rows, "Iteration 2").marks[both.id]).toContain("current");
    expect(rowOf(rows, "Iteration 0").marks[both.id]).toEqual(["selected"]);
  });

  it("treats a node with a start but no finish as not past", () => {
    const node: IterationNode = {
      id: 1,
      identifier: "r",
      name: "P",
      hasChildren: true,
      children: [
        {
          id: 2,
          identifier: "a",
          name: "A",
          hasChildren: false,
          attributes: { startDate: "2020-01-01T00:00:00Z" },
        },
      ],
    };
    const { rows } = iterationRows(node, [], TODAY);
    expect(rows[1]!.past).toBeUndefined();
    expect(rows[1]!.start).toBe("2020-01-01");
  });
});

describe("compareIterations", () => {
  const node = (name: string, startDate?: string) =>
    ({
      name,
      identifier: name,
      ...(startDate ? { attributes: { startDate } } : {}),
    }) as IterationNode;

  it("orders by start date, then by name with numbers in order, undated last", () => {
    const list = [
      node("Release 1"),
      node("Sprint 10", "2026-03-01T00:00:00Z"),
      node("Sprint 2", "2026-01-05T00:00:00Z"),
      node("B Sprint", "2026-01-05T00:00:00Z"),
      node("Archive"),
      node("Sprint 9", "2026-03-01T00:00:00Z"),
    ];
    expect([...list].sort(compareIterations).map((n) => n.name)).toEqual([
      "B Sprint",
      "Sprint 2",
      "Sprint 9",
      "Sprint 10",
      "Archive",
      "Release 1",
    ]);
  });
});

describe("hidePast", () => {
  it("keeps non-past rows, a past current sprint, and the parent of a shown row", () => {
    const { tree, teams } = structureFixture("scrum");
    const { rows } = iterationRows(tree, teams, "2026-12-10");
    const names = hidePast(rows).map((r) => r.name);
    // Sprint 1-3, B Sprint 1, C Sprint 1 are past; Sprint 3 is team-b's current sprint, C Sprint 1 team-c's.
    expect(names).toEqual([
      "My Scrum project",
      "Sprint 3",
      "Sprint 4",
      "Sprint 5",
      "Release 1",
      "C Sprint 1",
      "C Sprint 2",
      "C Sprint 3",
      "C Sprint 4",
    ]);
  });

  it("drops a past parent when nothing under it stays", () => {
    const rows = [
      { key: "p", name: "P", depth: 0, hasChildren: true, marks: {} },
      {
        key: "p\\r",
        name: "R",
        depth: 1,
        hasChildren: true,
        finish: "2020-01-02",
        past: true,
        marks: {},
      },
      {
        key: "p\\r\\s",
        name: "S",
        depth: 2,
        hasChildren: false,
        finish: "2020-01-01",
        past: true,
        marks: {},
      },
    ];
    expect(hidePast(rows).map((r) => r.name)).toEqual(["P"]);
  });
});
