import { describe, expect, it } from "vitest";
import { SCOPE_KEY, parseScope } from "./scope";

describe("scope (FR-001)", () => {
  it("is Mine unless Whole team was saved", () => {
    expect(parseScope("team")).toBe("team");
    expect(parseScope("mine")).toBe("mine");
  });

  it("falls back to Mine for anything else", () => {
    for (const v of [undefined, null, "", "Team", "all", 1, {}, ["team"]])
      expect(parseScope(v)).toBe("mine");
  });

  it("is kept under one key shared by every view", () => {
    expect(SCOPE_KEY).toBe("romeo-azdo.team.scope");
  });
});
