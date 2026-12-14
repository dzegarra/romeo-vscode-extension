import { describe, expect, it } from "vitest";
import { activityNeeds, itemsOf, itemsOfPersonIn, meterOf, type LoadItem } from "./load";

const item = (over: Partial<LoadItem> & { id: number }): LoadItem => ({
  category: "Proposed",
  amount: 1,
  ...over,
});

describe("meterOf", () => {
  it("splits by category and keeps the total as the sum", () => {
    const m = meterOf(
      [
        item({ id: 1, category: "Completed", amount: 2 }),
        item({ id: 2, category: "InProgress", amount: 3 }),
        item({ id: 3, category: "Resolved", amount: 1 }),
        item({ id: 4, category: "Proposed", amount: 4 }),
        item({ id: 5, category: "Removed", amount: 9 }),
        item({ id: 6, amount: undefined }),
      ],
      10,
      "h",
    );
    expect(m).toEqual({
      done: 2,
      inProgress: 4,
      notStarted: 4,
      capacity: 10,
      over: false,
      notEstimated: 1,
      unit: "h",
    });
  });

  it("over looks at the total, done included", () => {
    const done = item({ id: 1, category: "Completed", amount: 20 });
    expect(meterOf([done], 10, "").over).toBe(true);
    expect(meterOf([item({ id: 1, category: "Completed", amount: 10 })], 10, "").over).toBe(false);
    expect(meterOf([done, item({ id: 2, amount: 11 })], 10, "").over).toBe(true);
  });

  it("no capacity is never over", () => {
    const m = meterOf([item({ id: 1, amount: 5 })], undefined, "");
    expect(m.over).toBe(false);
    expect(m.capacity).toBeUndefined();
  });
});

describe("Task hours", () => {
  const tasks: LoadItem[] = [
    item({ id: 1, assignee: "ann", activity: "Dev", amount: 5 }),
    item({ id: 2, assignee: "ann", activity: null, amount: 2 }),
    item({ id: 3, activity: "Dev", amount: 4 }),
    item({ id: 4, assignee: "bo", activity: "Test", amount: 3 }),
  ];

  it("a person's total takes every activity, the unassigned one too", () => {
    expect(meterOf(itemsOf(tasks, "ann"), 8, "h").notStarted).toBe(7);
    expect(meterOf(itemsOfPersonIn(tasks, "ann", "Dev"), 3, "h").over).toBe(true);
  });

  it("an activity's need counts unassigned Tasks; the unassigned activity has no bar", () => {
    const needs = activityNeeds(tasks, { Dev: 8, Test: 10, "": 5 });
    expect(needs).toEqual([
      { activity: "Dev", need: 9, hours: 8, short: true, missing: 1 },
      { activity: "Test", need: 3, hours: 10, short: false, missing: 0 },
    ]);
  });

  it("an activity with Tasks and no capacity is a bar against 0", () => {
    expect(activityNeeds(tasks, {}).find((n) => n.activity === "Dev")).toMatchObject({
      hours: 0,
      short: true,
    });
  });
});
