import { describe, expect, it } from "vitest";
import { shouldVirtualize, VIRTUAL_THRESHOLD } from "./threshold.ts";

describe("shouldVirtualize", () => {
  it("leaves lists of up to 100 rows whole", () => {
    expect(VIRTUAL_THRESHOLD).toBe(100);
    expect(shouldVirtualize(0)).toBe(false);
    expect(shouldVirtualize(100)).toBe(false);
  });
  it("virtualizes past 100", () => {
    expect(shouldVirtualize(101)).toBe(true);
    expect(shouldVirtualize(500)).toBe(true);
  });
});
