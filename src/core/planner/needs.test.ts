import { describe, expect, it } from "vitest";
import { needsOf } from "./needs";
import type { TeamSprint } from "./release";

const sp = (start: number, key?: string): TeamSprint => ({
  team: "Apps",
  path: "",
  name: "S",
  start,
  end: start + 13,
  ...(key ? { projected: true as const, cadence: { key, start } } : {}),
});

describe("needsOf", () => {
  it("lists the starts of the projected sprints once, earliest first", () => {
    expect(needsOf([sp(28, "a"), sp(0), sp(14, "a"), sp(28, "a")])).toEqual({
      cadence: "a",
      starts: [14, 28],
    });
  });
  it("needs nothing without a projected sprint of a cadence", () => {
    expect(needsOf([sp(0)])).toBeUndefined();
  });
  it("tells several cadences apart", () => {
    expect(needsOf([sp(14, "a"), sp(14, "b")])).toBe("several");
  });
});
