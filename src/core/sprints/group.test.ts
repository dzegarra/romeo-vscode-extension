import { describe, expect, it } from "vitest";
import { teamOf } from "../../../test/support/teamFixtures";
import { groupCurrentSprints } from "./group";

describe("groupCurrentSprints (003/FR-004)", () => {
  it("two teams on Iteration 2 → one sprint with both teams (Agile default + Team C)", () => {
    const groups = groupCurrentSprints([teamOf("agile"), teamOf("agile", "Team C")]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.teams.map((t) => t.name)).toEqual(["My Agile Project Team", "Team C"]);
  });

  it("two different sprints → two groups, by start date (Scrum default + Team B)", () => {
    const groups = groupCurrentSprints([teamOf("scrum", "Team B"), teamOf("scrum")]);
    expect(groups.map((g) => g.sprint.name)).toEqual(["Sprint 2", "B Sprint 1"]);
  });

  it("a team with no current sprint adds no group (Team D)", () => {
    expect(groupCurrentSprints([teamOf("agile", "Team D")])).toEqual([]);
  });
});
