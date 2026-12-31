import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS, isErrorAnswer, projectFixture, teamAnswer } from "../../../test/fixtures";
import type { CapacityAnswer } from "../answers";
import { dayToIso, parseDay } from "../planner/dates";
import { workingDayList } from "../planner/people/memberEdits";
import { peopleOf, takingPart, type SprintPeople } from "../planner/people/participation";
import { expandRanges, type DayRange } from "../team/daysOff";
import { calendarDifferences, dayRuns, type CalendarCompareInput } from "./compare";

const d = (iso: string) => parseDay(iso)!;
const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-31T12:00:00Z");
const ME = "ana";

const sprint = (
  teamId: string,
  sprintId: string,
  start: string,
  end: string,
  off: string[] = [],
) => ({
  teamId,
  sprintId,
  start: d(start),
  end: d(end),
  people: {
    [ME]: { activities: { Dev: 6 }, daysOff: off.map((x) => ({ start: x, end: x })) },
  } as SprintPeople,
});
// Monday 4 January 2027 to Friday 15; team B's sprint starts a week later.
const A1 = sprint("a", "a1", "2027-01-04", "2027-01-15");
const B1 = sprint("b", "b1", "2027-01-11", "2027-01-22");

const input = (over: Partial<CalendarCompareInput> = {}): CalendarCompareInput => ({
  me: ME,
  days: [],
  ignored: [],
  readAt: NOW,
  failed: false,
  now: NOW,
  today: d("2026-12-31"),
  capacities: [A1, B1],
  sprints: [],
  teamDaysOff: [],
  ...over,
});
const toAdd = (start: string, end: string, days: string[], ...sprints: string[]) => ({
  kind: "toAdd",
  start,
  end,
  days,
  sprints: sprints.map((s) => ({ teamId: s[0], sprintId: s })),
});

describe("calendarDifferences: days to add", () => {
  it("cuts a Friday to Sunday event to the Friday", () => {
    const days = ["2027-01-08", "2027-01-09", "2027-01-10"];
    expect(calendarDifferences(input({ days }))).toEqual([
      toAdd("2027-01-08", "2027-01-08", ["2027-01-08"], "a1"),
    ]);
  });

  it("keeps one range over a weekend and lists every team sprint it writes to", () => {
    const days = ["2027-01-08", "2027-01-11", "2027-01-12"];
    expect(calendarDifferences(input({ days }))).toEqual([
      toAdd("2027-01-08", "2027-01-12", days, "a1", "b1"),
    ]);
  });

  it("splits a range at a weekday that is no difference", () => {
    const capacities = [sprint("a", "a1", "2027-01-04", "2027-01-15", ["2027-01-05"])];
    const days = ["2027-01-04", "2027-01-05", "2027-01-06"];
    expect(calendarDifferences(input({ capacities, days })).map((x) => x.days)).toEqual([
      ["2027-01-04"],
      ["2027-01-06"],
    ]);
  });

  it("says nothing of a day off in one team only", () => {
    const capacities = [sprint("a", "a1", "2027-01-04", "2027-01-15", ["2027-01-12"]), B1];
    expect(calendarDifferences(input({ capacities, days: ["2027-01-12"] }))).toEqual([]);
  });

  it("leaves out a team day off of every covering sprint, but writes to all when one works", () => {
    const off = (teamId: string, sprintId: string) => ({
      teamId,
      sprintId,
      days: [{ start: "2027-01-12T00:00:00Z", end: "2027-01-12T00:00:00Z" }],
    });
    const days = ["2027-01-12"];
    expect(
      calendarDifferences(input({ days, teamDaysOff: [off("a", "a1"), off("b", "b1")] })),
    ).toEqual([]);
    expect(calendarDifferences(input({ days, teamDaysOff: [off("a", "a1")] }))).toEqual([
      toAdd("2027-01-12", "2027-01-12", days, "a1", "b1"),
    ]);
  });

  it("follows the working days of each team", () => {
    const sprints = [{ teamId: "a", sprintId: "a1", workingDays: ["saturday"] }];
    const days = ["2027-01-08", "2027-01-09"];
    expect(
      calendarDifferences(input({ capacities: [A1], sprints, days })).map((x) => x.days),
    ).toEqual([["2027-01-09"]]);
  });

  it("starts today, stops at the last sprint and leaves out ignored days", () => {
    const days = ["2027-01-05", "2027-01-06", "2027-01-07", "2027-01-25"];
    const got = calendarDifferences(
      input({ days, today: d("2027-01-06"), ignored: ["2027-01-07"] }),
    );
    expect(got.map((x) => x.days)).toEqual([["2027-01-06"]]);
  });

  it("leaves out sprints after the release, not taken part in or not read", () => {
    const days = ["2027-01-05"];
    const after = [{ teamId: "a", sprintId: "a1", afterRelease: true }];
    expect(calendarDifferences(input({ days, sprints: after }))).toEqual([]);
    expect(calendarDifferences(input({ days, me: "bob" }))).toEqual([]);
    expect(calendarDifferences(input({ days, capacities: [{ ...A1, people: {} }] }))).toEqual([]);
  });
});

describe("calendarDifferences: only in Azure DevOps, and how old the read is", () => {
  const capacities = [sprint("a", "a1", "2027-01-04", "2027-01-15", ["2027-01-13"])];
  const days = ["2027-01-05"];
  const kinds = (over: Partial<CalendarCompareInput>) =>
    calendarDifferences(input({ capacities, days, ...over })).map((x) => x.kind);

  it("lists the user's day off that the calendar lacks, with no sprint to write", () => {
    expect(calendarDifferences(input({ capacities }))).toEqual([
      {
        kind: "onlyInAzureDevOps",
        start: "2027-01-13",
        end: "2027-01-13",
        days: ["2027-01-13"],
        sprints: [],
      },
    ]);
    expect(calendarDifferences(input({ capacities, ignored: ["2027-01-13"] }))).toEqual([]);
  });

  it("needs a read that worked in the last 24 hours", () => {
    expect(kinds({ readAt: NOW - 24 * HOUR })).toEqual(["toAdd", "onlyInAzureDevOps"]);
    expect(kinds({ readAt: NOW - 25 * HOUR })).toEqual(["toAdd"]);
    expect(kinds({ failed: true })).toEqual(["toAdd"]);
  });

  it("keeps the days to add for 7 days", () => {
    expect(kinds({ failed: true, readAt: NOW - 7 * 24 * HOUR })).toEqual(["toAdd"]);
    expect(kinds({ failed: true, readAt: NOW - 7 * 24 * HOUR - 1 })).toEqual([]);
  });
});

describe("dayRuns", () => {
  it("makes one range per run of consecutive days", () => {
    expect(dayRuns(["2027-01-07", "2027-01-08", "2027-01-11"])).toEqual([
      { start: "2027-01-07", end: "2027-01-08" },
      { start: "2027-01-11", end: "2027-01-11" },
    ]);
  });
});

describe("the recorded capacities of the four processes", () => {
  it("adds only the calendar day the capacity lacks", () => {
    let compared = 0;
    for (const slug of PROJECT_SLUGS) {
      const team = projectFixture(slug).teams.find((t) => t.isDefault)!;
      const answer = teamAnswer<CapacityAnswer>(slug, team.name, "capacities-current.json");
      if (isErrorAnswer(answer)) continue;
      const people = peopleOf(answer);
      for (const me of takingPart(people)) {
        const off = expandRanges(people[me]!.daysOff as DayRange[]);
        const start = d(off[0] ?? "2027-01-04") - 7;
        const capacities = [{ teamId: "t", sprintId: "s", start, end: start + 27, people }];
        const free = workingDayList(start, start + 27)
          .map(dayToIso)
          .find((x) => !off.includes(x))!;
        const got = calendarDifferences(
          input({ me, capacities, today: start, days: [...off, free] }),
        );
        expect(got).toEqual([
          {
            kind: "toAdd",
            start: free,
            end: free,
            days: [free],
            sprints: [{ teamId: "t", sprintId: "s" }],
          },
        ]);
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(0);
  });
});
