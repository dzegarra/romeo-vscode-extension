import { describe, expect, it } from "vitest";
import { parseDay, type Day } from "./dates";
import { withWorkEndDay, workEndDay, workEndProblem } from "./workEndsBy";

const d = (iso: string): Day => parseDay(iso) as Day;

describe("Work must end by (043/FR-010)", () => {
  it("reads the release's day and ignores bad values", () => {
    const raw = { "P\\R1": "2027-01-15", "P\\R2": "soon", "P\\R3": 5, "P\\R4": "2027-02-30" };
    expect(workEndDay(raw, "P\\R1")).toBe(d("2027-01-15"));
    for (const key of ["P\\R2", "P\\R3", "P\\R4", "P\\R9"])
      expect(workEndDay(raw, key)).toBeUndefined();
    for (const bad of [undefined, null, "x", ["2027-01-15"]])
      expect(workEndDay(bad, "0")).toBeUndefined();
  });

  it("sets and clears one release, keeping the others", () => {
    const raw = { "P\\R1": "2027-01-15" };
    expect(withWorkEndDay(raw, "P\\R2", d("2027-03-01"))).toEqual({
      "P\\R1": "2027-01-15",
      "P\\R2": "2027-03-01",
    });
    expect(withWorkEndDay(raw, "P\\R1", undefined)).toEqual({});
  });

  it("accepts an empty text or a day within the release", () => {
    const range = { start: d("2027-01-04"), end: d("2027-03-28") };
    for (const ok of ["", "  ", "2027-01-04", " 2027-03-28 "])
      expect(workEndProblem(ok, range)).toBeUndefined();
    expect(workEndProblem("tomorrow", range)).toMatch("YYYY-MM-DD");
    for (const out of ["2027-01-03", "2027-03-29"])
      expect(workEndProblem(out, range)).toBe("Use a day of the release, 2027-01-04 to 2027-03-28");
  });
});
