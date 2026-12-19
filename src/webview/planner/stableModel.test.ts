import { describe, expect, it } from "vitest";
import { CAPACITY_BY_PERSON, CAPACITY_BY_TEAM_TASK_HOURS } from "./capacityFixtures.ts";
import { TODAY, planModelOf } from "./fixtures.ts";
import type { CapacityData, PlannerHostMessage } from "../plannerProtocol.ts";
import { buildCapacityBoard } from "./capacityBoard.ts";
import { buildSharedModel } from "./sharedBoard.ts";
import {
  SHARED_ACTIVITIES,
  SHARED_DATA,
  SHARED_NAMES,
  SHARED_RELEASE_END,
  SHARED_TODAY,
} from "./sharedFixtures.ts";
import { keepBoard, keepShared, stableFn } from "./stableModel.ts";

const inputOf = (messages: PlannerHostMessage[], grouping: "team" | "person") => {
  const capacity = messages.find((m) => m.type === "capacity");
  if (capacity?.type !== "capacity") throw new Error("fixture");
  const { type: _t, ...data } = capacity;
  return {
    plan: planModelOf(messages).plan,
    capacity: data as CapacityData,
    grouping,
    today: TODAY,
    open: new Set<string>(),
    unassignedOpen: false,
    onJoin: () => undefined,
    onToggleUnassigned: () => undefined,
    onOpenCapacityPage: () => undefined,
  };
};

describe("stable models (056/D5)", () => {
  for (const [name, messages, grouping] of [
    ["By team", CAPACITY_BY_TEAM_TASK_HOURS, "team"],
    ["By person", CAPACITY_BY_PERSON, "person"],
  ] as const) {
    it(`${name}: a rebuild from the same data keeps every group, and the output is the same`, () => {
      const input = inputOf(messages, grouping);
      const first = buildCapacityBoard(input);
      const again = buildCapacityBoard(input);
      const kept = keepBoard(first, again);
      expect(kept).toEqual(again);
      kept.groups.forEach((g, i) => expect(g).toBe(first.groups[i]));
    });

    it(`${name}: an open lane changes that lane's group only`, () => {
      const input = inputOf(messages, grouping);
      const first = buildCapacityBoard(input);
      const lane = first.groups.flatMap((g) => g.lanes)[0];
      if (!lane) throw new Error("fixture");
      const next = keepBoard(first, buildCapacityBoard({ ...input, open: new Set([lane.key]) }));
      const changed = next.groups.filter((g, i) => g !== first.groups[i]);
      expect(changed.map((g) => g.lanes.some((l) => l.key === lane.key))).not.toContain(false);
      expect(changed.length).toBeGreaterThan(0);
      expect(changed.length).toBeLessThan(first.groups.length);
    });
  }

  it("Members capacity: a person whose row did not change keeps their object", () => {
    const base = {
      data: SHARED_DATA,
      today: SHARED_TODAY,
      releaseEnd: SHARED_RELEASE_END,
      releaseName: "R3",
      names: SHARED_NAMES,
      activities: SHARED_ACTIVITIES,
    };
    const first = buildSharedModel(base);
    const same = keepShared(first, buildSharedModel(base));
    expect(same.people).toEqual(first.people);
    same.people.forEach((p, i) => expect(p).toBe(first.people[i]));
    const edited = keepShared(
      first,
      buildSharedModel({ ...base, hoursEdits: { u2: { "a/44": { Development: 3 } } } }),
    );
    const changed = edited.people.filter((p, i) => p !== first.people[i]);
    expect(changed.map((p) => p.id)).toEqual(["u2"]);
  });

  it("stableFn: one function per owner and key", () => {
    const owner = () => undefined;
    const a = stableFn(owner, "k", () => () => 1);
    expect(stableFn(owner, "k", () => () => 2)).toBe(a);
    expect(stableFn(owner, "j", () => () => 3)).not.toBe(a);
  });
});
