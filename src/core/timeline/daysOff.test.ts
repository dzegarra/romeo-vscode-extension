import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import { teamOf } from "../../../test/support/teamFixtures";
import { PEOPLE, USER, worldOf } from "../../../test/support/teamWorkFixtures";
import type { WorkItem } from "../myWork/model";
import { branchFacts } from "../sidebar/testing/facts";
import { buildDaysOff, type DayRange } from "../team/daysOff";
import type { PersonWork, TeamSnapshot } from "../team/snapshot";
import { offSpans } from "./daysOffSpans";
import { buildTimelineModel, type ViewModelInput } from "./viewModel";

// Days off on the model (015 US4; TIMELINE-60..62), on the agile project's current sprint.

const w = worldOf("agile");
const team = teamOf("agile");
const sprint = { start: team.current!.start!, finish: team.current!.finish! };
const start = Date.parse(`${team.current!.start}T12:00:00Z`);
const range = (a: string, b = a): DayRange => ({ start: `${a}T00:00:00Z`, end: `${b}T00:00:00Z` });

const cap = (who: { id: string; uniqueName?: string }, off: DayRange[]) => ({
  teamMembers: [
    {
      teamMember: {
        id: who.id,
        displayName: who.id,
        ...(who.uniqueName ? { uniqueName: who.uniqueName } : {}),
      },
      daysOff: off,
    },
  ],
});

function inputOf(over: Partial<ViewModelInput> = {}): ViewModelInput {
  return {
    list: listOf("agile"),
    items: new Map<number, WorkItem>(),
    process: processModelOf("agile"),
    teams: [team],
    updates: new Map(),
    branches: branchFacts(),
    now: new Date(start + 3 * 86_400_000),
    meId: USER.id,
    meUniqueName: USER.uniqueName,
    ...over,
  };
}

const snapshot = (): TeamSnapshot => ({
  state: "ready",
  people: PEOPLE.map((person): PersonWork => ({
    person,
    itemIds: w.requirement.filter((id) => w.owner.get(id)?.id === person.id),
    waiting: [],
  })),
  items: new Map(w.all as unknown as Map<number, WorkItem>),
  pullRequests: new Map(),
  ci: new Map(),
  context: w.ctx,
});

/** Two working days of the sprint, found on the axis the model draws. */
function workingDays(): string[] {
  return buildTimelineModel(inputOf())
    .axis!.days.filter((d) => !d.before && !d.after && !d.dayOff)
    .map((d) => d.date);
}

describe("offSpans", () => {
  const days = buildTimelineModel(inputOf()).axis!.days;
  const [a, b, c] = workingDays() as [string, string, string];

  it("joins neighbouring drawn days, names them by their labels, counts working days", () => {
    const spans = offSpans(days, [a, b], "Person 1");
    expect(spans).toHaveLength(1);
    expect(spans[0]).toMatchObject({ days: 2 });
    const labels = days.filter((d) => d.date === a || d.date === b).map((d) => d.label);
    expect(spans[0]!.title).toBe(`Person 1 · off ${labels[0]} – ${labels[1]}`);
    expect(spans[0]!.to - spans[0]!.from).toBe(2);
  });

  it("one day has no range, two apart are two spans, a day not drawn gives nothing", () => {
    expect(offSpans(days, [a], "You")[0]!.title).toBe(
      `You · off ${days.find((d) => d.date === a)!.label}`,
    );
    expect(offSpans(days, [a, c], "You")).toHaveLength(2);
    expect(offSpans(days, ["1999-01-01"], "You")).toEqual([]);
  });
});

describe("Mine (TIMELINE-62)", () => {
  it("the user's own days off are spans over every row, and an avatar-less mark above the day", () => {
    const [a, b] = workingDays() as [string, string];
    const daysOff = buildDaysOff([{ capacity: cap(USER, [range(a, b)]), teamDaysOff: [], sprint }]);
    const m = buildTimelineModel(inputOf({ daysOff }));
    expect(m.scope).toBe("mine");
    expect(m.daysOff.byPerson[USER.id]).toHaveLength(1);
    expect(m.daysOff.byPerson[USER.id]![0]!.days).toBe(2);
    expect(m.axis!.days.filter((d) => d.off).map((d) => d.date)).toEqual([a, b]);
    expect(m.axis!.days.find((d) => d.date === a)!.off).toEqual([{ name: "You", you: true }]);
    expect(m.personSections).toEqual([]);
  });

  it("without days off the model is what it was", () => {
    const m = buildTimelineModel(inputOf());
    expect(m.daysOff).toEqual({ byPerson: {}, axisDaysOff: [] });
    expect(m.axis!.days.some((d) => d.off)).toBe(false);
  });

  it("the user's days off are found by sign-in name when the id differs", () => {
    const [a] = workingDays() as [string];
    const daysOff = buildDaysOff([
      {
        capacity: cap({ id: "other", uniqueName: USER.uniqueName.toUpperCase() }, [range(a)]),
        teamDaysOff: [],
      },
    ]);
    expect(buildTimelineModel(inputOf({ daysOff })).daysOff.byPerson[USER.id]).toHaveLength(1);
  });
});

describe("a day off of every team is a weekend of the axis (FR-011)", () => {
  it("is not a column any more, and is listed in the model", () => {
    const [a] = workingDays() as [string];
    const before = buildTimelineModel(inputOf()).axis!.days.length;
    const daysOff = buildDaysOff([{ capacity: { teamMembers: [] }, teamDaysOff: [range(a)] }]);
    const m = buildTimelineModel(inputOf({ daysOff }));
    expect(m.axis!.days).toHaveLength(before - 1);
    expect(m.axis!.days.some((d) => d.date === a)).toBe(false);
    expect(m.daysOff.axisDaysOff).toEqual([a]);
  });
});

describe("Whole team (TIMELINE-60, 61)", () => {
  const [a, b, c] = workingDays() as [string, string, string];
  const iris = PEOPLE[0]!;
  const maya = PEOPLE[1]!;
  const model = (extra: DayRange[] = []) => {
    const daysOff = buildDaysOff([
      {
        capacity: {
          teamMembers: [
            ...cap(iris, [range(a, b)]).teamMembers,
            ...cap(maya, [range(a)]).teamMembers,
            ...cap(USER, [range(a), ...extra]).teamMembers,
          ],
        },
        teamDaysOff: [],
        sprint,
      },
    ]);
    return buildTimelineModel(
      inputOf({
        daysOff,
        team: {
          scope: "team",
          snapshot: snapshot(),
          user: { id: USER.id, name: "You", uniqueName: USER.uniqueName },
        },
      }),
    );
  };

  it("each person has their spans, found by id", () => {
    const m = model();
    expect(m.daysOff.byPerson[iris.id]).toHaveLength(1);
    expect(m.daysOff.byPerson[iris.id]![0]!.title).toMatch(/^Person 1 · off .+ – .+$/);
    expect(m.daysOff.byPerson[maya.id]![0]!.title).toMatch(/^Person 2 · off [A-Z][a-z] \d+$/);
    expect(m.daysOff.byPerson[USER.id]![0]!.title).toMatch(/^You · off /);
    expect(m.daysOff.byPerson[PEOPLE[2]!.id]).toBeUndefined();
  });

  it("the summary says how many days off, singular for one", () => {
    const m = model([range(c)]);
    const sum = (id: string) => m.personSections.find((p) => p.id === id)!.summary;
    expect(sum(iris.id)).toMatch(/(^| · )2 days off$/);
    expect(sum(maya.id)).toMatch(/(^| · )1 day off$/);
    expect(sum(USER.id)).toMatch(/(^| · )2 days off$/);
    expect(sum(PEOPLE[2]!.id)).not.toMatch(/off/);
  });

  it("the axis carries the key of each person off, so two of one name both show (016)", () => {
    const [a] = workingDays() as [string];
    const twins: PersonWork[] = [
      { person: { id: "t1", name: "Twin", personKey: "aad.one" }, itemIds: [], waiting: [] },
      { person: { id: "t2", name: "Twin", personKey: "aad.two" }, itemIds: [], waiting: [] },
      { person: { id: "t3", name: "Plain" }, itemIds: [], waiting: [] },
    ];
    const daysOff = buildDaysOff([
      {
        capacity: {
          teamMembers: ["t1", "t2", "t3"].flatMap((id) => cap({ id }, [range(a)]).teamMembers),
        },
        teamDaysOff: [],
        sprint,
      },
    ]);
    const m = buildTimelineModel(
      inputOf({
        daysOff,
        team: {
          scope: "team",
          snapshot: { ...snapshot(), people: twins },
          user: { id: USER.id, name: "You", uniqueName: USER.uniqueName },
        },
      }),
    );
    const off = m.axis!.days.find((d) => d.date === a)!.off!;
    expect(off.filter((p) => p.name === "Twin").map((p) => p.personKey)).toEqual([
      "aad.one",
      "aad.two",
    ]);
    expect(off.find((p) => p.name === "Plain")).not.toHaveProperty("personKey");
    expect(m.personSections.find((s) => s.id === "t1")?.personKey).toBe("aad.one");
    expect(m.personSections.find((s) => s.id === "t3")).not.toHaveProperty("personKey");
  });

  it("the axis names who is off on each day: the user first, then by name", () => {
    const m = model();
    const on = (date: string) => m.axis!.days.find((d) => d.date === date)!.off;
    expect(on(a)).toEqual([
      { name: "You", you: true },
      { name: iris.name, you: false },
      { name: maya.name, you: false },
    ]);
    expect(on(b)).toEqual([{ name: iris.name, you: false }]);
    expect(on(c)).toBeUndefined();
  });
});
