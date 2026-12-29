import { describe, expect, it } from "vitest";
import type { PlannerItem } from "./items";
import { badgeLevel, cardBadges, dependencyBadge, hasError, itemBadges, sortBadges } from "./risks";

const item = (
  id: number,
  from: number,
  to: number,
  extra: Partial<PlannerItem> = {},
): PlannerItem => ({
  id,
  rev: 1,
  type: "T",
  title: "t",
  state: "s",
  level: "requirement",
  tone: "new",
  open: true,
  iterationPath: "P",
  from,
  to,
  outside: false,
  predecessorIds: [],
  successorIds: [],
  ...extra,
});

describe("dependencyBadge (PLANNER-14 by dates, FR-009)", () => {
  it("late: the predecessor comes after; same: the sprints share a day; before: nothing", () => {
    expect(dependencyBadge({ from: 20, to: 30 }, { from: 10, to: 20 })).toBe("late");
    expect(dependencyBadge({ from: 10, to: 20 }, { from: 10, to: 20 })).toBe("same");
    expect(dependencyBadge({ from: 15, to: 25 }, { from: 10, to: 20 })).toBe("same");
    expect(dependencyBadge({ from: 0, to: 10 }, { from: 10, to: 20 })).toBeUndefined();
    expect(dependencyBadge({}, { from: 10, to: 20 })).toBeUndefined();
  });
});

describe("itemBadges", () => {
  const pred = item(1, 20, 30);
  const byId = new Map([[1, pred]]);
  it("an open requirement after its predecessor is late; a bug can only be late", () => {
    expect(itemBadges(item(2, 10, 20, { predecessorIds: [1] }), byId)).toEqual(["late"]);
    expect(itemBadges(item(2, 20, 30, { predecessorIds: [1], level: "bug" }), byId)).toEqual([]);
    expect(itemBadges(item(2, 20, 30, { predecessorIds: [1] }), byId)).toEqual(["same"]);
  });
  it("a done predecessor, a done item and an outside item give nothing", () => {
    const done = new Map([[1, { ...pred, open: false }]]);
    expect(itemBadges(item(2, 10, 20, { predecessorIds: [1] }), done)).toEqual([]);
    expect(itemBadges(item(2, 10, 20, { predecessorIds: [1], open: false }), byId)).toEqual([]);
    expect(itemBadges(item(2, 10, 20, { predecessorIds: [1], outside: true }), byId)).toEqual([]);
  });
  it("a sprint that is not the team's gives sprint", () => {
    expect(itemBadges(item(2, 10, 20, { foreignSprint: true }), byId)).toEqual(["sprint"]);
  });
});

describe("badge order", () => {
  it("worst first, once each; only late is an error", () => {
    expect(sortBadges(["same", "late", "sprint", "late"])).toEqual(["late", "sprint", "same"]);
    expect(cardBadges([["same"], ["late", "same"]])).toEqual(["late", "same"]);
    expect(hasError(["sprint"])).toBe(false);
    expect(badgeLevel("late")).toBe("error");
  });
});

describe("an item on the release iteration (060 FR-013)", () => {
  it("never gives or gets late or same", () => {
    const whole = { from: 0, to: 100, wholeRelease: true as const };
    expect(dependencyBadge(whole, { from: 10, to: 20 })).toBeUndefined();
    expect(dependencyBadge({ from: 10, to: 20 }, whole)).toBeUndefined();
    expect(dependencyBadge({ from: 200, to: 210 }, whole)).toBeUndefined();
  });
});
