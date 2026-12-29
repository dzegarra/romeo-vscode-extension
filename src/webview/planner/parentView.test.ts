import { describe, expect, it } from "vitest";
import { parentView, type DropQuery } from "./usePlannerDrag.ts";

const sprints = (lane: string) =>
  lane === "A"
    ? [{ label: "S1", start: 100, end: 113, members: [] }]
    : lane === "B"
      ? [{ label: "T1", start: 100, end: 113, members: [] }]
      : [];
const query = (parentId: number | undefined, lane = "A"): DropQuery => ({
  item: { id: 7, lane, iterationPath: "P\\S1", ...(parentId === undefined ? {} : { parentId }) },
  titleOf: () => "Checkout",
  sprintsOf: sprints,
  releaseStart: 90,
  pxPerWeek: 80,
});

describe("parentView", () => {
  it("labels the parent", () => {
    expect(parentView(query(1), 5, "A", 100)).toMatchObject({
      refused: false,
      text: "Parent: #5 Checkout",
      parent: { id: 5 },
    });
  });
  it("is no target for its own Feature in its own lane", () => {
    expect(parentView(query(5), 5, "A", 100)).toBeUndefined();
  });
  it("names the team of another lane", () => {
    expect(parentView(query(1), 5, "B", 100)?.text).toBe("Parent: #5 Checkout · to B");
  });
  it("does not look for a sprint for an item on the release iteration (060/FR-013)", () => {
    const q = query(1);
    const v = parentView({ ...q, item: { ...q.item, wholeRelease: true } }, 5, "C", 100);
    expect(v?.refused).toBe(false);
  });
  it("refuses a lane with no sprint on the day", () => {
    const v = parentView(query(1), 5, "C", 100);
    expect(v).toMatchObject({ refused: true });
    expect(v?.text).toContain("C has no sprint");
  });
});
