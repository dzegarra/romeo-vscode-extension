import { describe, expect, it } from "vitest";
import { myWorkQuery, needsTimePrecision } from "./query";

describe("myWorkQuery (004/FR-001, FR-002)", () => {
  it("limits to the project and to me, all sprints in one IN", () => {
    expect(myWorkQuery(["P\\Sprint 2", "P\\Release 1\\B Sprint 1"])).toBe(
      "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.AssignedTo] = @Me AND [System.IterationPath] IN ('P\\Sprint 2', 'P\\Release 1\\B Sprint 1') ORDER BY [System.Id]",
    );
  });
  it("doubles quotes (API-WIQL-10) and removes duplicates without case", () => {
    expect(myWorkQuery(["P\\Bob's sprint", "p\\bob's SPRINT"])).toContain(
      "IN ('P\\Bob''s sprint')",
    );
  });
  it("no sprint → no query at all (never 1=1)", () => {
    expect(myWorkQuery([])).toBeUndefined();
    expect(myWorkQuery([""])).toBeUndefined();
  });
  it("the changed-since variant needs timePrecision (API-WIQL-6, 006 T010)", () => {
    const q = myWorkQuery(["P\\S1"], { changedSince: "2026-11-14T10:00:00.123Z" });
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
