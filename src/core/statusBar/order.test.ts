import { describe, expect, it } from "vitest";
import { STATUS_BAR_PRIORITY } from "./order";

describe("status bar order", () => {
  it("goes alarm, place, work item, CI, reviews, my PRs, work to fix", () => {
    const order = Object.entries(STATUS_BAR_PRIORITY)
      .sort(([, a], [, b]) => b - a)
      .map(([name]) => name);
    expect(order).toEqual([
      "branchBreak",
      "place",
      "workItem",
      "ci",
      "reviews",
      "myPullRequests",
      "rulesToFix",
    ]);
  });

  it("keeps the numbers of the worktree item (91) and the work item (90)", () => {
    expect(STATUS_BAR_PRIORITY.place).toBe(91);
    expect(STATUS_BAR_PRIORITY.workItem).toBe(90);
  });

  it("puts the work to fix right of my pull requests (STATUSBAR-ORDER-1)", () => {
    expect(STATUS_BAR_PRIORITY.rulesToFix).toBe(86);
    expect(STATUS_BAR_PRIORITY.rulesToFix).toBeLessThan(STATUS_BAR_PRIORITY.myPullRequests);
  });

  it("has no two items on the same priority", () => {
    const values = Object.values(STATUS_BAR_PRIORITY);
    expect(new Set(values).size).toBe(values.length);
  });
});
