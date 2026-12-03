import { describe, expect, it } from "vitest";
import { PR_ABBREV, refAbbrev } from "./refAbbrev";

describe("refAbbrev", () => {
  it.each([
    ["Product Backlog Item", "PBI"],
    ["User Story", "US"],
    ["Bug", "Bug"],
    ["Task", "Task"],
    ["Epic", "Epic"],
    ["  Product   Backlog  Item ", "PBI"],
    ["change request", "CR"],
  ])("%s -> %s", (name, expected) => {
    expect(refAbbrev(name)).toBe(expected);
  });

  it("a pull request is PR", () => {
    expect(PR_ABBREV).toBe("PR");
  });

  it("empty or blank input gives undefined", () => {
    expect(refAbbrev("")).toBeUndefined();
    expect(refAbbrev("   ")).toBeUndefined();
    expect(refAbbrev(undefined)).toBeUndefined();
  });
});
