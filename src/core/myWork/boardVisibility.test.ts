import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import { boardMarker, type TeamPlan } from "./boardVisibility";

const area = (value: string, includeChildren = false) => ({ value, includeChildren });

describe("boardMarker (004 story 5, FR-009)", () => {
  it("Scrum #48 is marked: Team B owns the area but did not select Sprint 2", () => {
    const list = listOf("scrum", ["My Scrum project Team", "Team B"], { boardVisibility: true });
    const marked = list.groups.flatMap((g) => g.cards.open).filter((c) => c.boardMarker);
    expect(marked.map((c) => [c.id, c.boardMarker])).toEqual([
      [48, { area: "My Scrum project\\Team B", teams: ["Team B"], sprint: "Sprint 2" }],
    ]);
  });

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
