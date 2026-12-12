import { describe, expect, it } from "vitest";
import type { CapacityAnswer } from "../../answers";
import type { LoadItem } from "./load";
import {
  NO_MEMBERSHIP_EDITS,
  assignedOutside,
  notTakingPart,
  outsideCards,
  outsideCount,
  sprintParticipation,
  participantsWithEdits,
  peopleOf,
  takesPartWithEdits,
  takingPart,
  withJoin,
  withLeave,
  withoutJoin,
  type SprintPeople,
} from "./participation";

const who = (p: { id?: string; uniqueName?: string }) => ({
  id: "",
  displayName: "",
  uniqueName: "",
  ...p,
});
const answer: CapacityAnswer = {
  teamMembers: [
    {
      teamMember: who({ id: "ID-JUAN", uniqueName: "juan@x" }),
      activities: [{ capacityPerDay: 6, name: "Dev" }],
    },
    {
      teamMember: who({ uniqueName: "Pedro@x" }),
      activities: [{ capacityPerDay: 0, name: "Dev" }],
    },
    { teamMember: who({ uniqueName: "ana@x" }), activities: [] },
    {
      teamMember: who({ uniqueName: "lia@x" }),
      activities: [{ capacityPerDay: 2, name: null }],
      daysOff: [{ start: "2026-03-03T00:00:00Z", end: "2026-03-04T00:00:00Z" }],
    },
    { teamMember: who({}) },
  ],
};

describe("peopleOf and takingPart", () => {
  const people = peopleOf(answer);
  it("keys by person key, the unassigned activity as an empty name, days off kept", () => {
    expect(Object.keys(people)).toEqual(["id-juan", "pedro@x", "ana@x", "lia@x"]);
    expect(people["lia@x"]).toEqual({
      activities: { "": 2 },
      daysOff: [{ start: "2026-03-03T00:00:00Z", end: "2026-03-04T00:00:00Z" }],
    });
  });
  it("an entry at 0 h takes part; no activity does not; no answer is nobody", () => {
    expect(takingPart(people)).toEqual(["id-juan", "pedro@x", "lia@x"]);
    expect(peopleOf(undefined)).toEqual({});
  });
  it("members with no entry are offered", () => {
    expect(notTakingPart(people, ["id-juan", "ana@x", "zoe@x"])).toEqual(["ana@x", "zoe@x"]);
  });
});

describe("join and leave edits", () => {
  const read: SprintPeople = { juan: { activities: { Dev: 4 }, daysOff: [] } };
  const sprints = ["s1", "s2", "s3", "s4"];
  const part = (edits: typeof NO_MEMBERSHIP_EDITS, personId: string, sprintId: string) =>
    takesPartWithEdits({ read, edits, personId, teamId: "B", sprintId, teamSprintIds: sprints });

  it("without edits it is what was read", () => {
    expect(part(NO_MEMBERSHIP_EDITS, "juan", "s2")).toBe(true);
    expect(part(NO_MEMBERSHIP_EDITS, "pedro", "s2")).toBe(false);
  });
  it("join this sprint only", () => {
    const e = withJoin(NO_MEMBERSHIP_EDITS, {
      personId: "pedro",
      teamId: "B",
      fromSprintId: "s2",
      onlyThis: true,
    });
    expect([1, 2, 3, 4].map((n) => part(e, "pedro", `s${n}`))).toEqual([false, true, false, false]);
  });
  it("join from this sprint on, and only in that team", () => {
    const e = withJoin(NO_MEMBERSHIP_EDITS, {
      personId: "pedro",
      teamId: "B",
      fromSprintId: "s2",
      onlyThis: false,
    });
    expect([1, 2, 3, 4].map((n) => part(e, "pedro", `s${n}`))).toEqual([false, true, true, true]);
    expect(
      takesPartWithEdits({
        read,
        edits: e,
        personId: "pedro",
        teamId: "A",
        sprintId: "s3",
        teamSprintIds: sprints,
      }),
    ).toBe(false);
  });
  it("leave from a sprint on; a later join brings them back", () => {
    const left = withLeave(NO_MEMBERSHIP_EDITS, {
      personId: "juan",
      teamId: "B",
      fromSprintId: "s3",
    });
    expect([1, 2, 3, 4].map((n) => part(left, "juan", `s${n}`))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    const back = withJoin(left, {
      personId: "juan",
      teamId: "B",
      fromSprintId: "s4",
      onlyThis: true,
    });
    expect([3, 4].map((n) => part(back, "juan", `s${n}`))).toEqual([false, true]);
  });
  it("leave in one sprint only (Remove user): the sprints after it keep them", () => {
    const left = withLeave(NO_MEMBERSHIP_EDITS, {
      personId: "juan",
      teamId: "B",
      fromSprintId: "s2",
      onlyThis: true,
    });
    expect([1, 2, 3, 4].map((n) => part(left, "juan", `s${n}`))).toEqual([true, false, true, true]);
  });
  it("an unknown sprint changes nothing; withoutJoin takes the edit back", () => {
    const j = { personId: "pedro", teamId: "B", fromSprintId: "s2", onlyThis: false };
    const e = withJoin(NO_MEMBERSHIP_EDITS, j);
    expect(part(e, "pedro", "sX")).toBe(false);
    expect(withoutJoin(e, j)).toEqual(NO_MEMBERSHIP_EDITS);
  });
  it("participants list the read ones, the joined and not the left", () => {
    let e = withJoin(NO_MEMBERSHIP_EDITS, {
      personId: "pedro",
      teamId: "B",
      fromSprintId: "s2",
      onlyThis: true,
    });
    e = withLeave(e, { personId: "juan", teamId: "B", fromSprintId: "s2" });
    const list = (sprintId: string) =>
      participantsWithEdits({ read, edits: e, teamId: "B", sprintId, teamSprintIds: sprints });
    expect(list("s1")).toEqual(["juan"]);
    expect(list("s2")).toEqual(["pedro"]);
  });
});

describe("assignedOutside", () => {
  // Activities and assignees are opaque: the same logic serves every process (Agile, CMMI, Basic, Scrum).
  const item = (
    id: number,
    assignee: string | undefined,
    over: Partial<LoadItem> = {},
  ): LoadItem => ({
    id,
    assignee,
    activity: "Dev",
    amount: 4,
    category: "InProgress",
    ...over,
  });
  const items = [
    item(1, "juan"),
    item(2, "rosa"),
    item(3, undefined),
    item(4, "pedro", { activity: null }),
    item(5, "rosa", { category: "Removed" }),
  ];
  it("lists work of non-participants, not unassigned or removed work", () => {
    const out = assignedOutside({
      items,
      participants: new Set(["juan"]),
      members: new Set(["pedro"]),
    });
    expect(out).toEqual([
      { id: 2, assignee: "rosa", member: false },
      { id: 4, assignee: "pedro", member: true },
    ]);
    expect(outsideCount(out)).toBe(2);
  });
  it("is empty when everybody takes part", () => {
    expect(assignedOutside({ items, participants: new Set(["juan", "rosa", "pedro"]) })).toEqual(
      [],
    );
  });
});

describe("outsideCards and sprintParticipation (FR-004, FR-019)", () => {
  const people: SprintPeople = {
    ana: { activities: { Dev: 2, Design: 1.25 }, daysOff: [] },
    zed: { activities: {}, daysOff: [] },
  };
  const items: LoadItem[] = [
    { id: 1, assignee: "ana", category: "Proposed" },
    { id: 2, assignee: "bob", category: "Proposed" },
    { id: 3, assignee: "cy", category: "InProgress" },
    { id: 4, assignee: "bob", category: "Removed" },
    { id: 5, category: "Proposed" },
  ];
  it("marks the items of people who take no part, told apart by membership", () => {
    expect(
      outsideCards({ items, people, members: ["ana", "bob"], team: "A", sprint: "S1" }),
    ).toEqual({
      "2": { person: "bob", team: "A", sprint: "S1", reason: "noCapacity" },
      "3": { person: "cy", team: "A", sprint: "S1", reason: "notMember" },
    });
  });
  it("takes every assignee as a member when the members are unknown", () => {
    const out = outsideCards({ items, people, team: "A", sprint: "S1" });
    expect(Object.values(out).map((c) => c.reason)).toEqual(["noCapacity", "noCapacity"]);
  });
  it("lists who takes part with hours per day and who could", () => {
    expect(
      sprintParticipation({
        teamId: "t",
        team: "A",
        sprintId: "s",
        sprint: "S1",
        people,
        members: ["ana", "zed", "bob"],
      }),
    ).toMatchObject({
      taking: [{ person: "ana", hoursPerDay: 3.3 }],
      notTaking: ["zed", "bob"],
    });
  });
});
