import { describe, expect, it, vi } from "vitest";
import type { PlanItemModel } from "../components/PlanCard/planCardTypes.ts";
import { withOutsideMarks } from "./releaseOutside.ts";

const item = { level: "requirement", id: 7, title: "T" } as unknown as PlanItemModel;
const items = new Map([[7, item]]);
const capacity = {
  people: [{ key: "r", name: "Rosa" }],
  outside: {
    "7": { person: "r", team: "Team B", sprint: "Sprint 3", reason: "notMember" as const },
  },
} as never;

describe("withOutsideMarks", () => {
  it("marks the card and its action opens the Capacity planner", () => {
    const open = vi.fn();
    const mark = withOutsideMarks(items, capacity, open).get(7)?.outside;
    expect(mark?.text).toBe("Rosa is not a member of Team B");
    expect(mark?.action).toBe("Add Rosa in the Capacity planner…");
    mark?.onAdd?.();
    expect(open).toHaveBeenCalledOnce();
  });
  it("leaves the cards alone without capacity data", () => {
    expect(withOutsideMarks(items, undefined, vi.fn())).toBe(items);
  });
});
