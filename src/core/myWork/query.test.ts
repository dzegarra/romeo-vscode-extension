import { describe, expect, it } from "vitest";
import { myWorkQuery, needsTimePrecision } from "./query";

describe("myWorkQuery (004/FR-001, FR-002)", () => {
  const s = (path: string, ...areas: [string, boolean][]) => ({
    path,
    areas: areas.map(([value, includeChildren]) => ({ value, includeChildren })),
  });
  it("limits to the project and to me, every sprint to its teams' areas, in one query", () => {
    expect(myWorkQuery([s("P\\Sprint 2", ["P\\A", true]), s("P\\R1\\B 1", ["P\\B", false])])).toBe(
      "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.AssignedTo] = @Me AND (([System.IterationPath] = 'P\\Sprint 2' AND ([System.AreaPath] UNDER 'P\\A')) OR ([System.IterationPath] = 'P\\R1\\B 1' AND ([System.AreaPath] = 'P\\B'))) ORDER BY [System.Id]",
    );
  });
  it("a release folder a Kanban team uses shows only that team's areas", () => {
    const q = myWorkQuery([s("P\\MVP R3", ["P\\User Experience", false])]);
    expect(q).toContain(
      "([System.IterationPath] = 'P\\MVP R3' AND ([System.AreaPath] = 'P\\User Experience'))",
    );
  });
  it("a sprint shared by two teams joins their areas once", () => {
    const q = myWorkQuery([s("P\\S1", ["P\\A", true]), s("p\\s1", ["p\\a", true], ["P\\B", true])]);
    expect(q).toContain(
      "(([System.IterationPath] = 'P\\S1' AND ([System.AreaPath] UNDER 'P\\A' OR [System.AreaPath] UNDER 'P\\B')))",
    );
  });
  it("a sprint whose teams have no area is not limited by area", () => {
    expect(myWorkQuery([s("P\\S1")])).toContain("AND ([System.IterationPath] = 'P\\S1') ORDER");
  });
  it("doubles quotes (API-WIQL-10)", () => {
    expect(myWorkQuery([s("P\\Bob's sprint", ["P\\Bob's", true])])).toContain(
      "[System.IterationPath] = 'P\\Bob''s sprint' AND ([System.AreaPath] UNDER 'P\\Bob''s')",
    );
  });
  it("no sprint → no query at all (never 1=1)", () => {
    expect(myWorkQuery([])).toBeUndefined();
    expect(myWorkQuery([s("")])).toBeUndefined();
  });
  it("the changed-since variant needs timePrecision (API-WIQL-6, 006 T010)", () => {
    const q = myWorkQuery([s("P\\S1")], { changedSince: "2026-11-14T10:00:00.123Z" });
    expect(q).toContain("AND [System.ChangedDate] >= '2026-11-14T10:00:00.123Z'");
    expect(needsTimePrecision({ changedSince: "x" })).toBe(true);
    expect(needsTimePrecision({})).toBe(false);
  });
});

describe("sprint counts (019 FR-011)", () => {
  it("counts a state set of one sprint under the team areas, states from the process", async () => {
    const { sprintCountQuery } = await import("./query");
    const q = sprintCountQuery(
      "P\\S 1",
      [
        { value: "P\\A", includeChildren: true },
        { value: "P\\B", includeChildren: false },
      ],
      ["One", "Tw'o"],
    );
    expect(q).toContain("[System.IterationPath] = 'P\\S 1'");
    expect(q).toContain("[System.State] IN ('One', 'Tw''o')");
    expect(q).toContain("([System.AreaPath] UNDER 'P\\A' OR [System.AreaPath] = 'P\\B')");
  });

  it("leaves out the types of the task level, quotes doubled", async () => {
    const { sprintCountQuery } = await import("./query");
    const q = sprintCountQuery("P\\S", [], ["One"], ["Thing", "Bob's thing"]);
    expect(q).toContain("[System.WorkItemType] NOT IN ('Thing', 'Bob''s thing')");
    expect(sprintCountQuery("P\\S", [], ["One"])).not.toContain("WorkItemType");
  });

  it("folds Resolved into done or in progress by the setting, for both sources", async () => {
    const { foldCounts } = await import("./query");
    const c = { byCategory: { Proposed: 1, InProgress: 2, Resolved: 3, Completed: 4 }, total: 10 };
    expect(foldCounts(c, false).byCategory).toEqual({ Proposed: 1, InProgress: 5, Completed: 4 });
    expect(foldCounts(c, true).byCategory).toEqual({ Proposed: 1, InProgress: 2, Completed: 7 });
  });
});
