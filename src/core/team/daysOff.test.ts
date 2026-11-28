import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS, isErrorAnswer, projectFixture, teamAnswer } from "../../../test/fixtures";
import type { CapacityAnswer } from "../answers";
import {
  buildDaysOff,
  daysOffOf,
  expandRanges,
  type DayRange,
  type TeamDaysOffRead,
} from "./daysOff";

const SPRINT = { start: "2026-11-23", finish: "2026-12-04" };
const ana = {
  id: "00000000-0000-4000-8000-0000000000aa",
  uniqueName: "Ana@Example.test",
};
const bob = {
  id: "00000000-0000-4000-8000-0000000000bb",
  uniqueName: "bob@example.test",
};

const cap = (...members: { who: typeof ana; off: DayRange[] }[]): CapacityAnswer => ({
  teamMembers: members.map((m) => ({
    teamMember: {
      id: m.who.id,
      displayName: m.who.uniqueName,
      uniqueName: m.who.uniqueName,
    },
    activities: [{ capacityPerDay: 6, name: "" }],
    daysOff: m.off,
  })),
});
const one = (d: string): DayRange => ({
  start: `${d}T00:00:00Z`,
  end: `${d}T00:00:00Z`,
});
const read = (over: Partial<TeamDaysOffRead> = {}): TeamDaysOffRead => ({
  capacity: { teamMembers: [] },
  teamDaysOff: [],
  sprint: SPRINT,
  ...over,
});

describe("expandRanges (API-TEAM-19)", () => {
  it("takes UTC whole days and `end` is the last day off, inclusive", () => {
    expect(expandRanges([{ start: "2026-11-27T00:00:00Z", end: "2026-11-28T00:00:00Z" }])).toEqual([
      "2026-11-27",
      "2026-11-28",
    ]);
    expect(expandRanges([one("2026-12-03")])).toEqual(["2026-12-03"]);
  });

  it("cuts to the current sprint, merges overlaps and skips a bad range", () => {
    expect(
      expandRanges(
        [
          { start: "2026-11-20T00:00:00Z", end: "2026-11-24T00:00:00Z" },
          one("2026-11-24"),
          { start: "nope", end: "2026-11-24T00:00:00Z" },
          one("2026-12-30"),
        ],
        SPRINT,
      ),
    ).toEqual(["2026-11-23", "2026-11-24"]);
  });

  it("does not walk a range for ever", () => {
    expect(
      expandRanges([{ start: "2000-01-01T00:00:00Z", end: "2100-01-01T00:00:00Z" }]).length,
    ).toBeLessThanOrEqual(366);
  });
});

describe("buildDaysOff", () => {
  it("while a team is still being read, no day is an axis day off; the members keep their team's", () => {
    const common = read({ teamDaysOff: [one("2026-12-03")], members: [bob] });
    expect(buildDaysOff([common]).axisDaysOff).toEqual(["2026-12-03"]);
    const d = buildDaysOff([common], { pending: true });
    expect(d.axisDaysOff).toEqual([]);
    expect(daysOffOf(d, bob)).toEqual(["2026-12-03"]);
  });

  it("a member's days off come from the Capacity, matched by id, else by sign-in name", () => {
    const d = buildDaysOff([
      read({
        capacity: cap({
          who: ana,
          off: [one("2026-11-25"), one("2026-11-26")],
        }),
      }),
    ]);
    expect(daysOffOf(d, { id: ana.id })).toEqual(["2026-11-25", "2026-11-26"]);
    expect(daysOffOf(d, { id: "other", uniqueName: "ana@example.test" })).toEqual([
      "2026-11-25",
      "2026-11-26",
    ]);
    expect(daysOffOf(d, { uniqueName: "ANA@example.test" })).toHaveLength(2);
    expect(daysOffOf(d, bob)).toEqual([]);
  });

  it("a Capacity member without identity id is matched by sign-in name", () => {
    const answer: CapacityAnswer = {
      teamMembers: [
        {
          teamMember: {
            id: "",
            displayName: "Ana",
            uniqueName: "ana@example.test",
          },
          daysOff: [one("2026-11-25")],
        },
      ],
    };
    const d = buildDaysOff([read({ capacity: answer })]);
    expect(daysOffOf(d, { id: ana.id, uniqueName: "ana@example.test" })).toEqual(["2026-11-25"]);
  });

  it("a team day off of every team read is an axis day off", () => {
    const d = buildDaysOff([
      read({ teamDaysOff: [one("2026-11-26"), one("2026-12-01")] }),
      read({ teamDaysOff: [one("2026-11-26")] }),
    ]);
    expect(d.axisDaysOff).toEqual(["2026-11-26"]);
  });

  it("one only some teams have is a day off of those teams' members, not of the axis", () => {
    const d = buildDaysOff([
      read({
        capacity: cap({ who: ana, off: [] }),
        teamDaysOff: [one("2026-11-26"), one("2026-12-01")],
        members: [bob],
      }),
      read({
        capacity: cap({ who: { id: "c", uniqueName: "c@x" }, off: [] }),
        teamDaysOff: [one("2026-11-26")],
      }),
    ]);
    expect(d.axisDaysOff).toEqual(["2026-11-26"]);
    expect(daysOffOf(d, ana)).toEqual(["2026-12-01"]);
    expect(daysOffOf(d, bob)).toEqual(["2026-12-01"]);
    expect(daysOffOf(d, { id: "c" })).toEqual([]);
  });

  it("a team with a single read: its team days off are the axis'", () => {
    const d = buildDaysOff([read({ teamDaysOff: [one("2026-12-03")] })]);
    expect(d.axisDaysOff).toEqual(["2026-12-03"]);
  });

  it("an unreadable Capacity or team days off gives nothing from that team, silently", () => {
    const d = buildDaysOff([
      read({ capacity: undefined, teamDaysOff: [one("2026-11-26")] }),
      read({
        capacity: cap({ who: bob, off: [one("2026-11-30")] }),
        teamDaysOff: undefined,
      }),
      read({
        capacity: cap({ who: ana, off: [one("2026-11-25")] }),
        teamDaysOff: [],
      }),
    ]);
    expect(d.axisDaysOff).toEqual([]);
    expect(daysOffOf(d, ana)).toEqual(["2026-11-25"]);
    expect(daysOffOf(d, bob)).toEqual([]);
  });

  it("an unreadable team does not stop the day off the readable ones share", () => {
    const d = buildDaysOff([
      read({ teamDaysOff: [one("2026-11-26")] }),
      read({ capacity: undefined }),
    ]);
    expect(d.axisDaysOff).toEqual(["2026-11-26"]);
  });

  it("nothing read: nothing", () => {
    expect(buildDaysOff([]).axisDaysOff).toEqual([]);
    expect(buildDaysOff([]).byPerson.size).toBe(0);
  });

  it("a person off in two teams has their days merged once", () => {
    const d = buildDaysOff([
      read({ capacity: cap({ who: ana, off: [one("2026-11-25")] }) }),
      read({
        capacity: cap({
          who: ana,
          off: [one("2026-11-25"), one("2026-11-27")],
        }),
      }),
    ]);
    expect(daysOffOf(d, ana)).toEqual(["2026-11-25", "2026-11-27"]);
    expect(d.byPerson.size).toBe(1);
  });
});

describe("the recorded answers of the four processes", () => {
  it("read as the answers say: the Capacity days off of a member, then the team day off", () => {
    let withMember = 0;
    for (const slug of PROJECT_SLUGS) {
      const team = projectFixture(slug).teams.find((t) => t.isDefault)!;
      const capacity = teamAnswer<CapacityAnswer>(slug, team.name, "capacities-current.json");
      const daysOff = teamAnswer<{ daysOff?: DayRange[] }>(
        slug,
        team.name,
        "teamdaysoff-sprint.json",
      );
      if (isErrorAnswer(capacity) || isErrorAnswer(daysOff) || !daysOff.daysOff) continue;
      const d = buildDaysOff([{ capacity, teamDaysOff: daysOff.daysOff }]);
      for (const m of capacity.teamMembers) {
        const mine = daysOffOf(d, { id: m.teamMember.id });
        const own = expandRanges(m.daysOff ?? []);
        expect(mine).toEqual(expect.arrayContaining(own));
        if (own.length) withMember++;
      }
      expect(d.axisDaysOff).toEqual(expandRanges(daysOff.daysOff));
    }
    expect(withMember).toBeGreaterThanOrEqual(1);
  });

  it("scrum: Friday and Saturday of the user, and a team day off on 3 December", () => {
    const team = projectFixture("scrum").teams.find((t) => t.isDefault)!;
    const d = buildDaysOff([
      {
        capacity: teamAnswer<CapacityAnswer>(
          "scrum",
          team.name,
          "capacities-current.json",
        ) as CapacityAnswer,
        teamDaysOff: (
          teamAnswer<{ daysOff: DayRange[] }>("scrum", team.name, "teamdaysoff-sprint.json") as {
            daysOff: DayRange[];
          }
        ).daysOff,
      },
    ]);
    expect(daysOffOf(d, { id: "00000000-0000-4000-8000-000000000001" })).toEqual([
      "2026-11-27",
      "2026-11-28",
    ]);
    expect(d.axisDaysOff).toEqual(["2026-12-03"]);
  });
});
