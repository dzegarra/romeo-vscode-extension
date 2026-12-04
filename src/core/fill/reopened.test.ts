import { describe, expect, it } from "vitest";
import { isReopened } from "./reopened";

describe("isReopened", () => {
  it("is true for an earlier category", () => {
    expect(isReopened(["Resolved"], "InProgress")).toBe(true);
    expect(isReopened(["Resolved"], "Proposed")).toBe(true);
    expect(isReopened(["Completed"], "Resolved")).toBe(true);
  });
  it("is false for the same or a later category", () => {
    expect(isReopened(["Resolved"], "Resolved")).toBe(false);
    expect(isReopened(["Resolved"], "Completed")).toBe(false);
  });
  it("uses the earliest category of the entry's states", () => {
    expect(isReopened(["Completed", "Resolved"], "Resolved")).toBe(false);
    expect(isReopened(["Completed", "Resolved"], "InProgress")).toBe(true);
  });
  it("Removed and Unknown never count", () => {
    expect(isReopened(["Resolved"], "Removed")).toBe(false);
    expect(isReopened(["Resolved"], "Unknown")).toBe(false);
    expect(isReopened(["Removed"], "Proposed")).toBe(false);
    expect(isReopened(["Unknown", "Resolved"], "InProgress")).toBe(true);
    expect(isReopened([], "Proposed")).toBe(false);
  });
});
