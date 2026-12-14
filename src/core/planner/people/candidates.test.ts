import { describe, expect, it } from "vitest";
import {
  activitiesOf,
  candidateOf,
  candidatesFor,
  freeRoom,
  meterAfter,
  rankCandidates,
  type Candidate,
  type CandidatePerson,
} from "./candidates";
import { meterOf, type LoadItem } from "./load";

const item = (
  amount: number | undefined,
  category: LoadItem["category"] = "Proposed",
): LoadItem => ({
  id: 1,
  amount,
  category,
});
const person = (
  name: string,
  team: string,
  activities: string[],
  capacity: number | undefined,
  items: LoadItem[] = [],
): CandidatePerson => ({ person: name, team, activities, capacity, items });

describe("free room", () => {
  it("is capacity minus the total load, done included, never below 0", () => {
    expect(freeRoom(meterOf([item(3), item(2, "InProgress"), item(4, "Completed")], 8, ""))).toBe(
      0,
    );
    expect(freeRoom(meterOf([item(3), item(2, "Completed")], 8, ""))).toBe(3);
    expect(freeRoom(meterOf([item(9)], 8, ""))).toBe(0);
  });
  it("is none without capacity", () => {
    expect(freeRoom(meterOf([], undefined, ""))).toBeUndefined();
  });
  it("skips items without an estimate", () => {
    expect(freeRoom(meterOf([item(undefined), item(2)], 5, ""))).toBe(3);
  });
});

describe("activitiesOf", () => {
  it("lists the named activities with hours", () => {
    expect(activitiesOf({ hours: { A: 8, B: 0, "": 4, C: 2 } })).toEqual(["A", "C"]);
  });
});

describe("meterAfter", () => {
  it("adds the estimate as not started and checks over", () => {
    const meter = meterOf([item(6)], 8, "");
    expect(meterAfter(meter, 2).over).toBe(false);
    expect(meterAfter(meter, 3)).toMatchObject({ notStarted: 9, over: true });
  });
  it("is the same meter without an estimate or capacity", () => {
    const meter = meterOf([item(6)], 8, "");
    expect(meterAfter(meter, undefined)).toBe(meter);
    expect(meterAfter(meterOf([], undefined, ""), 3).over).toBe(false);
  });
});

describe("candidateOf", () => {
  it("matches the activity, gives free room and the preview", () => {
    const c = candidateOf(person("Bo", "T1", ["Design"], 8, [item(6)]), {
      activity: "Design",
      estimate: 3,
    });
    expect(c).toEqual({
      person: "Bo",
      team: "T1",
      activityMatch: true,
      free: 2,
      preview: 3,
      over: true,
    });
  });
  it("is a match for anyone when the item has no activity, and has no preview without an estimate", () => {
    expect(candidateOf(person("Bo", "T1", [], 8), {})).toEqual({
      person: "Bo",
      team: "T1",
      activityMatch: true,
      free: 8,
    });
  });
  it("has no free room without capacity", () => {
    const c = candidateOf(person("Bo", "T1", ["Design"], undefined), { activity: "Dev" });
    expect(c).toEqual({ person: "Bo", team: "T1", activityMatch: false });
  });
});

describe("rankCandidates", () => {
  const c = (person: string, team: string, activityMatch: boolean, free?: number): Candidate => ({
    person,
    team,
    activityMatch,
    ...(free === undefined ? {} : { free }),
  });
  it("puts the activity first, then the team, then room, then name; no capacity last", () => {
    const list = [
      c("Zed", "B", true, 9),
      c("Ana", "A", false, 9),
      c("Cy", "A", true, 1),
      c("Bo", "A", true, 4),
      c("Di", "A", true),
      c("Al", "A", true, 4),
    ];
    const before = [...list];
    expect(rankCandidates(list, { team: "A" }).map((x) => x.person)).toEqual([
      "Al",
      "Bo",
      "Cy",
      "Di",
      "Zed",
      "Ana",
    ]);
    expect(list).toEqual(before);
  });
  it("ignores the team when none", () => {
    expect(
      rankCandidates([c("Ana", "A", true, 1), c("Zed", "B", true, 5)]).map((x) => x.person),
    ).toEqual(["Zed", "Ana"]);
  });
  it("keeps one row per person and team", () => {
    const rows = rankCandidates([c("Di", "B", true, 1), c("Di", "A", true, 1)]);
    expect(rows.map((r) => r.team)).toEqual(["A", "B"]);
  });
});

describe("candidatesFor", () => {
  it("ranks people for an item of a team", () => {
    const people = [
      person("Zed", "B", ["Dev"], 10),
      person("Ann", "A", ["Dev"], 4, [item(3)]),
      person("Bo", "A", ["Design"], 20),
    ];
    const ranked = candidatesFor(people, { team: "A", activity: "Dev", estimate: 2 });
    expect(ranked.map((r) => r.person)).toEqual(["Ann", "Zed", "Bo"]);
    expect(ranked[0]).toMatchObject({ free: 1, preview: 2, over: true });
  });
});
