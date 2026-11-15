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
