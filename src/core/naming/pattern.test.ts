import { describe, expect, it } from "vitest";
import { parsePattern, patternWarning } from "./pattern";

// Ported from OLD isValidPullRequestTitle: the format is now a setting.
const TITLE = parsePattern(String.raw`^\[\d+(?:,\s*\d+)*\] [^:\s][^:]*: \S`);

describe("parsePattern", () => {
  it("empty or not a string is off and not invalid", () => {
    expect(parsePattern("")).toMatchObject({ regex: undefined, invalid: false });
    expect(parsePattern("  ")).toMatchObject({ regex: undefined, invalid: false });
    expect(parsePattern(undefined)).toMatchObject({ regex: undefined, invalid: false });
  });
  it("an invalid expression is off and flagged, for the caller to log once", () => {
    expect(parsePattern("([")).toMatchObject({ regex: undefined, invalid: true, text: "([" });
  });
});

describe("patternWarning", () => {
  it.each([
    "[123,554] FUI Administration: Show the network configuration",
    "[66280] FUI Administration: Access point label",
    "[1, 2] PMUI Dashboard: x y",
    "[1] A: b: c",
  ])("accepts %s", (title) => {
    expect(patternWarning(TITLE, title)).toBeUndefined();
  });
  it.each(["Fix stuff", "[abc] X: y", "[1]X: y", "[1] X:", "[1] : y"])("warns on %s", (title) => {
    expect(patternWarning(TITLE, title)).toContain("Does not match the team pattern");
  });
  it("says nothing with the pattern off or an empty value", () => {
    expect(patternWarning(parsePattern(""), "anything")).toBeUndefined();
    expect(patternWarning(TITLE, "  ")).toBeUndefined();
  });
  it("ignores case", () => {
    expect(patternWarning(parsePattern("^feature/"), "FEATURE/x")).toBeUndefined();
  });
});
