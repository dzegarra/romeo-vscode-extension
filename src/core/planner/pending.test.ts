import { describe, expect, it } from "vitest";
import { advance, pendingIds, pendingPath, writingOf, writingText } from "./pending";
import { writeRequest, type WritePlan } from "./writes";

const step = (id: number) => ({
  request: writeRequest(id, 1, [], "d"),
  revert: [],
  line: { id, field: "f", old: "a", new: "b" },
});
const plan: WritePlan = { title: "Moved", steps: [step(1), step(2), step(3)] };

describe("pending", () => {
  it("marks the ids not yet written", () => {
    let info = writingOf(plan, [{ id: 1, path: "P\\S2" }]);
    expect([...pendingIds(info)]).toEqual([1, 2, 3]);
    info = advance(advance(info));
    expect([...pendingIds(info)]).toEqual([3]);
    expect(pendingPath(info, 1)).toBe("P\\S2");
    expect(pendingPath(info, 2)).toBeUndefined();
    expect(pendingIds(undefined).size).toBe(0);
  });
  it("advance stops at the total", () => {
    let info = writingOf(plan, []);
    for (let i = 0; i < 5; i++) info = advance(info);
    expect(info.done).toBe(3);
  });
  it("footer text", () => {
    expect(writingText({ ids: [1009], done: 3, total: 7 })).toBe("Writing #1009 · 3 of 7…");
    expect(writingText({ ids: [], done: 0, total: 0 })).toBe("Writing · 0 of 0…");
  });
});
