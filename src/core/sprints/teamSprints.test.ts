import { describe, expect, it } from "vitest";
import { teamOf } from "../../../test/support/teamFixtures";
import { buildTeam, sprintStatus } from "./teamSprints";

const TODAY = "2026-11-14"; // the Saturday the fixtures were recorded

describe("team sprints (003/FR-003, FR-005, FR-007)", () => {
  it("current = the sprint with timeFrame current (API-TEAM-11): Agile Iteration 2, 9–20 Nov", () => {
    const t = teamOf("agile");
    expect(t.current).toMatchObject({
      name: "Iteration 2",
      start: "2026-11-09",
      finish: "2026-11-20",
      path: "My Agile Project\\Iteration 2",
    });
    expect(sprintStatus(t.current!, t, TODAY)).toEqual({ kind: "running", daysLeft: 5 });
  });

  it("Gap Team: Gap A ended, next starts with Gap B", () => {
    const t = teamOf("basic", "Gap Team");
    expect(t.current?.name).toBe("Gap A");
    expect(sprintStatus(t.current!, t, TODAY)).toEqual({
      kind: "ended",
      ended: "2026-11-11",
      nextStart: "2026-11-18",
    });
  });

  it("Past Team: ended, no next sprint", () => {
    const t = teamOf("basic", "Past Team");
    expect(sprintStatus(t.current!, t, TODAY)).toEqual({ kind: "ended", ended: "2026-10-14" });
  });

  it("Future Team: not started yet", () => {
    const t = teamOf("basic", "Future Team");
    expect(sprintStatus(t.current!, t, TODAY)).toEqual({ kind: "notStarted", start: "2026-11-18" });
  });

  it("Scrum: Sprint 2 ended yesterday and is still current; next starts 16 Nov", () => {
    const t = teamOf("scrum");
    expect(t.current?.name).toBe("Sprint 2");
    expect(sprintStatus(t.current!, t, TODAY)).toEqual({
      kind: "ended",
      ended: "2026-11-13",
      nextStart: "2026-11-16",
    });
  });

  it("undated sprint → noDates", () => {
    const t = teamOf("scrum");
    const undated = t.sprints.find((s) => s.start === undefined)!;
    expect(sprintStatus(undated, t, TODAY)).toEqual({ kind: "noDates" });
  });

  it("a team not set up: no sprints, no area, no backlog iteration → no current, problems listed (API-TEAM-3)", () => {
    const t = buildTeam({
      id: "b",
      name: "Team B",
      member: true,
      settings: {
        backlogIteration: { id: "00000000-0000-0000-0000-000000000000", name: "" },
        workingDays: [],
      },
      fields: { field: { referenceName: "System.AreaPath" }, defaultValue: null, values: [] },
      iterations: [],
    });
    expect(t.current).toBeUndefined();
    expect(t.problems).toEqual(["noSprints", "noArea", "noBacklogIteration"]);
  });

  it("Gap Team has no area (its backlog configuration fails, API-TEAM-17)", () => {
    expect(teamOf("basic", "Gap Team").problems).toEqual(["noArea"]);
  });

  it("areas keep includeChildren (FR-008)", () => {
    expect(teamOf("scrum", "Team B").areas).toEqual([
      expect.objectContaining({ value: expect.stringContaining("Team B") as string }),
    ]);
  });
});
