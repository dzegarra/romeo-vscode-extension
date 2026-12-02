import { describe, expect, it } from "vitest";
import {
  DEFAULT_PR_OPTIONS,
  isPrOptionKey,
  isPrOptionValue,
  normalizePrOptions,
} from "./prOptions";

describe("the PRs tab options (020 FR-005, FR-009)", () => {
  it("knows the four keys and no other", () => {
    for (const k of ["includeOptional", "reviewedPeriod", "completedPeriod", "showDrafts"])
      expect(isPrOptionKey(k)).toBe(true);
    for (const k of ["overdueAfterDays", "organization", "toString", "__proto__", 1, undefined])
      expect(isPrOptionKey(k)).toBe(false);
  });

  it("checks the value of each key", () => {
    expect(isPrOptionValue("showDrafts", false)).toBe(true);
    expect(isPrOptionValue("showDrafts", "yes")).toBe(false);
    expect(isPrOptionValue("reviewedPeriod", "active")).toBe(true);
    expect(isPrOptionValue("completedPeriod", "active")).toBe(false);
    expect(isPrOptionValue("completedPeriod", "month")).toBe(false);
  });

  it("reads defaults for missing or invalid values", () => {
    expect(normalizePrOptions({})).toEqual(DEFAULT_PR_OPTIONS);
    expect(
      normalizePrOptions({ includeOptional: "x", reviewedPeriod: "week", completedPeriod: 3 }),
    ).toEqual({ ...DEFAULT_PR_OPTIONS, reviewedPeriod: "week" });
  });
});
