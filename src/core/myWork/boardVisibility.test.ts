import { describe, expect, it } from "vitest";
import { teamOf } from "../../../test/support/teamFixtures";
import { boardMarker, teamPlan, type TeamPlan } from "./boardVisibility";

const area = (value: string, includeChildren = false) => ({ value, includeChildren });

describe("boardMarker (025 notInSprintPlan)", () => {
  const teams: TeamPlan[] = [
    { name: "A", areas: [area("P")], sprintPaths: ["P\\S2"] },
    { name: "B", areas: [area("P\\B", true)], sprintPaths: ["P\\S1"] },
  ];

  it("covered by a team that selected the sprint → no marker", () => {
    expect(boardMarker("P\\B\\x", "P\\S1", "S1", teams)).toBeUndefined();
  });
  it("any team whose areas are unknown → no marker", () => {
    expect(boardMarker("P\\B", "P\\S2", "S2", [...teams, { name: "C" }])).toBeUndefined();
  });
  it("a covering team whose sprints are unknown → no marker", () => {
    expect(
      boardMarker("P\\B", "P\\S2", "S2", [teams[0]!, { name: "B", areas: [area("P\\B")] }]),
    ).toBeUndefined();
  });
  it("an area no team covers → no marker", () => {
    expect(boardMarker("Q\\Z", "P\\S2", "S2", teams)).toBeUndefined();
  });
  it("covered, sprint not selected → marker with the covering teams", () => {
    expect(boardMarker("p\\b", "P\\S2", "S2", teams)).toEqual({
      area: "p\\b",
      teams: ["B"],
      sprint: "S2",
    });
  });
});

describe("teamPlan (003 FR-007)", () => {
  it("a team that could not be read stays in the plans with unknown areas (silent)", () => {
    expect(teamPlan("X", undefined)).toEqual({ name: "X" });
  });
  it("a team with no area or no sprints is skipped", () => {
    expect(teamPlan("Gap Team", teamOf("basic", "Gap Team"))).toBeUndefined();
  });
  it("a set up team gives its areas and sprint paths", () => {
    const team = teamOf("scrum", "Team B");
    const plan = teamPlan(team.name, team)!;
    expect(plan.areas).toEqual(team.areas);
    expect(plan.sprintPaths).toEqual(team.sprints.map((s) => s.path));
  });
});
