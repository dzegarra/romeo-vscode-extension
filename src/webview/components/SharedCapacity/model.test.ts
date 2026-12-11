import { describe, expect, it } from "vitest";
import { sprintRunsText } from "./model.ts";

describe("sprintRunsText", () => {
  const names = ["Sprint 4", "Sprint 5", "Sprint 6", "Sprint 7"];
  it("joins consecutive sprints named alike", () => {
    expect(sprintRunsText(names, [[1, 2]])).toBe("Sprint 5–6");
  });
  it("names a single sprint and separates runs", () => {
    expect(sprintRunsText(names, [[0], [2, 3]])).toBe("Sprint 4, Sprint 6–7");
  });
  it("falls back to A – B for other names", () => {
    expect(sprintRunsText(["Alpha", "Beta"], [[0, 1]])).toBe("Alpha – Beta");
  });
});
