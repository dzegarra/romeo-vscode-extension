import { describe, expect, it } from "vitest";
import { addProgress, effortLeft, NO_PROGRESS, percentDone, progressOf } from "./progress";

const req = (tone: "new" | "committed" | "done", effort?: number) => ({
  level: "requirement" as const,
  tone,
  open: tone !== "done",
  ...(effort === undefined ? {} : { effort }),
});

describe("progress (FR-007)", () => {
  it("effort done over effort of all; an unestimated open requirement counts 0 and is counted apart", () => {
    const items = [
      req("done", 5),
      req("committed", 3),
      req("new"),
      { ...req("new", 2), level: "bug" as const },
    ];
    expect(progressOf(items)).toEqual({ done: 5, total: 8, unestimated: 1 });
    expect(effortLeft(items)).toBe(3);
    expect(percentDone(progressOf(items))).toBe(63);
  });
  it("sums parts; nothing to do is 0 %", () => {
    expect(
      addProgress({ done: 1, total: 2, unestimated: 1 }, { done: 2, total: 3, unestimated: 0 }),
    ).toEqual({
      done: 3,
      total: 5,
      unestimated: 1,
    });
    expect(percentDone(NO_PROGRESS)).toBe(0);
  });
});
