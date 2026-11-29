import { describe, expect, it } from "vitest";
import { openPredecessors } from "./openPredecessors";

describe("openPredecessors (005/FR-004, FR-005)", () => {
  it("open unless Completed or Removed (default)", () => {
    expect(
      openPredecessors(
        [
          { id: 16, category: "Proposed" },
          { id: 17, category: "InProgress" },
          { id: 18, category: "Resolved" },
          { id: 19, category: "Completed" },
          { id: 20, category: "Removed" },
        ],
        "InProgress",
      ),
    ).toEqual({ open: [16, 17, 18], unknown: 0 });
  });
  it("the done set is a setting", () => {
    expect(
      openPredecessors([{ id: 18, category: "Resolved" }], "Proposed", [
        "Completed",
        "Removed",
        "Resolved",
      ]).open,
    ).toEqual([]);
  });
  it("unreadable and Unknown predecessors are counted apart", () => {
    expect(
      openPredecessors(
        [{ id: 1 }, { id: 2, category: "Unknown" }, { id: 3, category: "Proposed" }],
        "Proposed",
      ),
    ).toEqual({ open: [3], unknown: 2 });
  });
  it("a closed item waits for nothing", () => {
    expect(openPredecessors([{ id: 16, category: "Proposed" }], "Completed")).toEqual({
      open: [],
      unknown: 0,
    });
  });
});
