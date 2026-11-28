import { describe, expect, it } from "vitest";
import { exceedsThreshold } from "./useDragPan.ts";

describe("useDragPan helpers", () => {
  it("needs more than 4 px", () => {
    expect(exceedsThreshold(3, 2)).toBe(false);
    expect(exceedsThreshold(4, 0)).toBe(false);
    expect(exceedsThreshold(3, 4)).toBe(true);
  });
});
