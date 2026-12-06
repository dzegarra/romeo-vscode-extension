import { describe, expect, it } from "vitest";
import { parseDay } from "../dates";
import {
  availabilityOf,
  daysOffIn,
  hoursIn,
  teamHours,
  totalHours,
  workingDaysOf,
  type CapacityMember,
  type SprintDays,
} from "./availability";

const day = (iso: string) => parseDay(iso) as number;
// Monday 2026-03-02 to Friday 2026-03-13: 10 working days.
const sprint: SprintDays = { path: "P\\S1", start: day("2026-03-02"), finish: day("2026-03-13") };
const range = (a: string, b = a) => ({ start: `${a}T00:00:00Z`, end: `${b}T00:00:00Z` });
const member = (over: Partial<CapacityMember> = {}): CapacityMember => ({
  person: "ann",
  activities: [{ capacityPerDay: 6, name: "Dev" }],
  daysOff: [],
  ...over,
});

describe("availability", () => {
  it("hours = capacity per day × working days minus team and own days off", () => {
    const a = availabilityOf({
      team: "T",
      sprint,
      member: member({ daysOff: [range("2026-03-04", "2026-03-05"), range("2026-03-09")] }),
      teamDaysOff: [range("2026-03-09"), range("2026-03-14")],
    });
    // 10 days - 2 own - 1 team (the same day off of both counts once) = 7
    expect(a.hours).toEqual({ Dev: 42 });
    expect(a).toMatchObject({ person: "ann", team: "T", sprint: "P\\S1" });
  });

  it("splits by activity and keeps the unassigned one under the empty key", () => {
    const a = availabilityOf({
      team: "T",
      sprint,
      member: member({
        activities: [
          { capacityPerDay: 4, name: "Dev" },
          { capacityPerDay: 2, name: "Test" },
          { capacityPerDay: 1, name: null },
        ],
      }),
    });
    expect(a.hours).toEqual({ Dev: 40, Test: 20, "": 10 });
    expect(totalHours(a)).toBe(70);
    expect(hoursIn(a, "Test")).toBe(20);
    expect(hoursIn(a, "Ops")).toBe(0);
  });

  it("the current sprint counts from today", () => {
    const base = { sprint, teamDaysOff: [], daysOff: [] };
    expect(workingDaysOf({ ...base, fromToday: day("2026-03-11") })).toBe(3);
    expect(workingDaysOf({ ...base, fromToday: day("2026-03-01") })).toBe(10);
    expect(workingDaysOf({ ...base, fromToday: day("2026-04-01") })).toBe(0);
  });

  it("honors the team's working days", () => {
    expect(workingDaysOf({ sprint, workingDays: ["monday"], teamDaysOff: [], daysOff: [] })).toBe(
      2,
    );
  });

  it("sums a team and lists the days off inside the sprint", () => {
    const a = availabilityOf({ team: "T", sprint, member: member() });
    const b = availabilityOf({
      team: "T",
      sprint,
      member: member({ person: "bo", activities: [{ capacityPerDay: 2, name: "Test" }] }),
    });
    expect(teamHours([a, b])).toBe(80);
    expect(teamHours([a, b], "Dev")).toBe(60);
    expect(daysOffIn({ daysOff: [range("2026-02-27", "2026-03-03")] }, sprint)).toEqual([
      "2026-03-02",
      "2026-03-03",
    ]);
  });
});
