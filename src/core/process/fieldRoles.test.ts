import { describe, expect, it } from "vitest";
import { teamBacklogOf } from "../../../test/support/processFixtures";
import { fieldRoles } from "./fieldRoles";

describe("fieldRoles (002/FR-007, API-PROC-3)", () => {
  it.each([
    ["basic", "Microsoft.VSTS.Scheduling.Effort", "Microsoft.VSTS.Common.StackRank"],
    ["agile", "Microsoft.VSTS.Scheduling.StoryPoints", "Microsoft.VSTS.Common.StackRank"],
    ["scrum", "Microsoft.VSTS.Scheduling.Effort", "Microsoft.VSTS.Common.BacklogPriority"],
    ["cmmi", "Microsoft.VSTS.Scheduling.Size", "Microsoft.VSTS.Common.StackRank"],
  ] as const)("%s", (slug, effort, order) => {
    const roles = teamBacklogOf(slug).fieldRoles;
    expect(roles).toMatchObject({
      effort,
      order,
      remainingWork: "Microsoft.VSTS.Scheduling.RemainingWork",
      team: "System.AreaPath",
    });
  });

  it("a role the process does not define is none", () => {
    expect(fieldRoles({ Order: "X.Order" })).toEqual({ order: "X.Order" });
    expect(fieldRoles(undefined)).toEqual({});
  });
});
