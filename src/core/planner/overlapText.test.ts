import { describe, expect, it } from "vitest";
import { parseDay } from "./dates";
import {
  formatDayRange,
  isShortNested,
  isShortOverlap,
  nestedTitle,
  overlapTitle,
} from "./overlapText";

const d = (iso: string) => parseDay(iso) as number;
const ov = (team: string, kept = "A", others = ["B"]) => ({
  team,
  kind: "same" as const,
  kept,
  others,
  from: 0,
  to: 1,
});

describe("overlap text", () => {
  it("formats day ranges", () => {
    expect(formatDayRange(d("2026-03-02"), d("2026-03-13"))).toBe("2–13 Mar");
    expect(formatDayRange(d("2026-03-25"), d("2026-04-07"))).toBe("25 Mar–7 Apr");
    expect(formatDayRange(d("2026-03-02"), d("2026-03-02"))).toBe("2 Mar");
  });
  it("titles by count and teams", () => {
    expect(overlapTitle([ov("Alpha")])).toBe("Iteration overlap in Alpha");
    expect(overlapTitle([ov("Alpha"), ov("Alpha")])).toBe("2 iteration overlaps in Alpha");
    expect(overlapTitle([ov("Alpha"), ov("Beta"), ov("Beta")])).toBe(
      "3 iteration overlaps in 2 teams",
    );
  });
  it("tells short paths from long", () => {
    expect(isShortOverlap(ov("T"))).toBe(true);
    expect(isShortOverlap(ov("T", "A", ["x".repeat(41)]))).toBe(false);
  });
});

describe("nested text", () => {
  const n = (team: string, outer = "P\\R3", inner = "P\\R3\\S1") => ({ team, outer, inner });
  it("titles by team or count of teams", () => {
    expect(nestedTitle([n("Team B")])).toBe("Nested iterations in Team B");
    expect(nestedTitle([n("Team B"), n("Team B", "P\\R4", "P\\R4\\S1")])).toBe(
      "Nested iterations in Team B",
    );
    expect(nestedTitle([n("Team B"), n("Team C")])).toBe("Nested iterations in 2 teams");
  });
  it("uses the sentence form for short paths only", () => {
    expect(isShortNested(n("T"))).toBe(true);
    expect(isShortNested(n("T", "x".repeat(41), "y"))).toBe(false);
  });
});
