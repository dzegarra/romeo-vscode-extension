import { describe, expect, it } from "vitest";
import { coverageLevel } from "./coverage";

describe("coverageLevel (021 FR-007)", () => {
  const all = { minimum: 60, target: 80, excellent: 95 };

  it("an unknown percent is unknown", () => {
    expect(coverageLevel(undefined, all)).toBe("unknown");
    expect(coverageLevel(Number.NaN, all)).toBe("unknown");
  });

  it("no thresholds: every known percent is neutral", () => {
    expect(coverageLevel(0, {})).toBe("neutral");
    expect(coverageLevel(100, {})).toBe("neutral");
  });

  it("below minimum low, below target fair, from target good, from excellent excellent", () => {
    expect(coverageLevel(59.9, all)).toBe("low");
    expect(coverageLevel(60, all)).toBe("fair");
    expect(coverageLevel(79.9, all)).toBe("fair");
    expect(coverageLevel(80, all)).toBe("good");
    expect(coverageLevel(94.9, all)).toBe("good");
    expect(coverageLevel(95, all)).toBe("excellent");
  });

  it("each threshold works alone", () => {
    expect(coverageLevel(40, { minimum: 50 })).toBe("low");
    expect(coverageLevel(50, { minimum: 50 })).toBe("neutral");
    expect(coverageLevel(70, { target: 80 })).toBe("fair");
    expect(coverageLevel(80, { target: 80 })).toBe("good");
    expect(coverageLevel(90, { excellent: 90 })).toBe("excellent");
    expect(coverageLevel(89, { excellent: 90 })).toBe("neutral");
  });

  it("excellent wins over a lower minimum or target", () => {
    expect(coverageLevel(50, { minimum: 60, excellent: 40 })).toBe("excellent");
  });
});
