import { describe, expect, it } from "vitest";
import type { CapacityDiff } from "../../../core/planner/people/memberEdits.ts";
import { groupByPerson } from "./applyGroups.ts";
import type { CapacityApplyLabels } from "./CapacityApplyDialog.tsx";

const labels: CapacityApplyLabels = {
  team: (t) => `Team ${t}`,
  sprint: (_t, s) => `Sprint ${s}`,
  person: (p) => p,
  activities: [
    { key: "Dev", label: "Development", colour: 0 },
    { key: "Test", label: "Testing", colour: 1 },
  ],
};
const diff = (
  teamId: string,
  sprintId: string,
  personId: string,
  oldA: Record<string, number>,
  newA: Record<string, number>,
  oldOff: { start: string; end: string }[] = [],
  newOff: { start: string; end: string }[] = [],
): CapacityDiff =>
  ({
    teamId,
    sprintId,
    personId,
    old: { activities: oldA, daysOff: oldOff },
    new: { activities: newA, daysOff: newOff },
  }) as CapacityDiff;
const off = { start: "2026-12-22", end: "2027-01-06" };

describe("groupByPerson", () => {
  const groups = groupByPerson(
    [
      diff("a", "1", "zed", { "": 1 }, { "": 2, Test: 1 }),
      diff("a", "1", "ana", { Dev: 3 }, {}, [], [off]),
      diff("b", "2", "ana", {}, { Dev: 2 }, [], [off]),
      diff("c", "3", "ana", { Dev: 1 }, { Dev: 1 }, [off], []),
    ],
    labels,
    [{ personId: "ana", teamId: "a", sprintId: "1", days: 1, kind: "over" }],
  );
  it("sorts people by name and counts their diffs", () => {
    expect(groups.map((g) => [g.name, g.changes])).toEqual([
      ["ana", 3],
      ["zed", 1],
    ]);
  });
  it("merges days off across teams with their scope", () => {
    expect(groups[0]?.daysOff).toEqual([
      { sign: "+", text: "Dec 22 – Jan 6", scope: "Team a, Team b" },
      { sign: "−", text: "Dec 22 – Jan 6", scope: "Team c" },
    ]);
  });
  it("says all teams when the range changes in every team of the person", () => {
    const g = groupByPerson(
      [diff("a", "1", "p", {}, {}, [], [off]), diff("b", "1", "p", {}, {}, [], [off])],
      labels,
    );
    expect(g[0]?.daysOff[0]?.scope).toBe("all teams");
  });
  it("orders activities as the planner does, No activity last; undefined is kept", () => {
    expect(groups[1]?.activities.map((a) => a.name)).toEqual(["Testing", "No activity"]);
    const dev = groups[0]?.activities[0];
    expect(dev?.teams.map((t) => t.sprints.map((s) => [s.old, s.now]))).toEqual([
      [[3, undefined]],
      [[undefined, 2]],
    ]);
  });
  it("words the notes of a person", () => {
    expect(groups[0]?.notes).toEqual(["1 day over target in Team a · Sprint 1"]);
    expect(groups[1]?.notes).toEqual([]);
  });
  it("joins the parts of a range cut at sprint ends, across teams", () => {
    const [ana] = groupByPerson(
      [
        diff("a", "1", "ana", {}, {}, [], [{ start: "2026-12-22", end: "2026-12-25" }]),
        diff("a", "2", "ana", {}, {}, [], [{ start: "2026-12-26", end: "2027-01-06" }]),
        diff("b", "7", "ana", {}, {}, [], [{ start: "2026-12-22", end: "2027-01-01" }]),
        diff("b", "8", "ana", {}, {}, [], [{ start: "2027-01-02", end: "2027-01-06" }]),
      ],
      labels,
    );
    expect(ana?.daysOff).toEqual([{ sign: "+", text: "Dec 22 – Jan 6", scope: "all teams" }]);
  });
  it("removes days off read from Azure DevOps (timestamps) and joins them with typed ones", () => {
    const [ana] = groupByPerson(
      [
        diff(
          "a",
          "1",
          "ana",
          {},
          {},
          [{ start: "2026-12-22T00:00:00Z", end: "2026-12-25T00:00:00Z" }],
          [],
        ),
        diff(
          "a",
          "2",
          "ana",
          {},
          {},
          [{ start: "2026-12-26T00:00:00Z", end: "2027-01-06T00:00:00Z" }],
          [],
        ),
        diff("b", "7", "ana", {}, {}, [], [{ start: "2027-02-02", end: "2027-02-06" }]),
      ],
      labels,
    );
    expect(ana?.daysOff).toEqual([
      { sign: "−", text: "Dec 22 – Jan 6", scope: "Team a" },
      { sign: "+", text: "Feb 2 – Feb 6", scope: "Team b" },
    ]);
  });

  it("shows only the range deleted when the kept ones come back typed", () => {
    const [ana] = groupByPerson(
      [
        diff(
          "a",
          "1",
          "ana",
          {},
          {},
          [
            { start: "2026-12-17T00:00:00Z", end: "2026-12-18T00:00:00Z" },
            { start: "2026-12-31T00:00:00Z", end: "2027-01-01T00:00:00Z" },
          ],
          [{ start: "2026-12-17", end: "2026-12-18" }],
        ),
      ],
      labels,
    );
    expect(ana?.daysOff).toEqual([{ sign: "−", text: "Dec 31 – Jan 1", scope: "all teams" }]);
  });
});
