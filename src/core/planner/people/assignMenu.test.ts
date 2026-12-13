import { describe, expect, it } from "vitest";
import {
  assignMenuContext,
  assignPackageMenus,
  candidateDescription,
  parseAssignTarget,
  rankedPeople,
  type CandidateCapacity,
  type TeamPerson,
} from "./assignMenu";

const SPRINT = "P\\Sprint 7";
const state = { planEditing: true, pbiMode: true };

describe("Assign to… context", () => {
  it("round-trips the ids and needs editing and PBI estimates", () => {
    expect(parseAssignTarget(assignMenuContext([3, 5], state))).toEqual([3, 5]);
    expect(
      parseAssignTarget(assignMenuContext([3], { ...state, planEditing: false })),
    ).toBeUndefined();
    expect(parseAssignTarget(assignMenuContext([3], { ...state, pbiMode: false }))).toBeUndefined();
    expect(parseAssignTarget({})).toBeUndefined();
    expect(parseAssignTarget(undefined)).toBeUndefined();
  });

  it("is a webview/context entry for both planners, hidden from the palette", () => {
    const { context, palette } = assignPackageMenus();
    expect(context[0]?.when).toBe(
      "webviewId =~ /^(romeo-azdo\\.planner|romeo-azdo\\.capacityPlanner)$/ && plannerCard && planEditing && pbiMode",
    );
    expect(palette).toEqual([{ command: "romeo-azdo.planner.assignTo", when: "false" }]);
  });
});

describe("rankedPeople", () => {
  const people: TeamPerson[] = [
    { team: "A", id: "i1", signIn: "ann@x", name: "Ann" },
    { team: "A", id: "i2", signIn: "bo@x", name: "Bo" },
    { team: "B", signIn: "cy@x", name: "Cy" },
  ];
  const av = (person: string, team: string, hours: number, act = "Dev") => ({
    person,
    team,
    sprint: SPRINT,
    hours: { [act]: hours },
    daysOff: [],
  });
  const data: CandidateCapacity = {
    availability: [av("i1", "A", 10), av("i2", "A", 10), av("cy@x", "B", 10, "Test")],
    loads: [
      {
        team: "A",
        sprint: SPRINT,
        item: { id: 1, assignee: "i1", amount: 4, category: "Proposed" },
      },
    ],
    conversion: { kind: "ratio", unitsPerDay: 1, focus: 1, hoursPerDay: 1 },
    velocity: [],
  };

  it("ranks activity match, then its team, then free room; matches id then sign-in", () => {
    const out = rankedPeople(people, data, {
      team: "A",
      sprint: SPRINT,
      activity: "Dev",
      estimate: 3,
    });
    expect(out.map((r) => r.name)).toEqual(["Bo", "Ann", "Cy"]);
    expect(out[0]?.signIn).toBe("bo@x");
    expect(out[0]?.candidate.free).toBe(10);
    expect(out[1]?.candidate.free).toBe(6);
    expect(out[2]?.candidate.activityMatch).toBe(false);
    expect(candidateDescription(out[1]!.candidate, "Dev")).toBe("A · Dev · 6 free · +3");
  });
});
