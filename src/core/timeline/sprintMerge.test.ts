import { describe, expect, it } from "vitest";
import { mergedLabel, mergeSprints } from "./sprintMerge";

const sp = (id: string, name: string, start = "2026-11-16", finish = "2026-11-27") => ({
  id,
  name,
  start,
  finish,
});

describe("mergedLabel", () => {
  it("the shared whole words", () => {
    expect(mergedLabel(["Team 1 Sprint 3", "Team 2 Sprint 3"])).toBe("Sprint 3");
    expect(mergedLabel(["Web Sprint 3 2026", "API Sprint 3 2026", "Sprint 3 2026 B"])).toBe(
      "Sprint 3 2026",
    );
  });
  it("identical names: the name", () => {
    expect(mergedLabel(["Sprint 3", "Sprint 3"])).toBe("Sprint 3");
  });
  it("nothing shared, or only digits and punctuation: N sprints", () => {
    expect(mergedLabel(["Alpha", "Beta"])).toBe("2 sprints");
    expect(mergedLabel(["Alpha 3", "Beta 3", "Gamma 3"])).toBe("3 sprints");
    expect(mergedLabel(["A - 1", "B - 2"])).toBe("2 sprints");
  });
  it("whole words only", () => {
    expect(mergedLabel(["Sprint3", "Sprint 3"])).toBe("2 sprints");
  });
});

describe("mergeSprints", () => {
  it("groups by equal dates, ignoring the time part", () => {
    const g = mergeSprints([
      sp("a", "Team 1 Sprint 3", "2026-11-16T00:00:00Z", "2026-11-27T00:00:00Z"),
      sp("b", "Team 2 Sprint 3"),
      sp("c", "Other", "2026-11-23", "2026-12-04"),
    ]);
    expect(g).toHaveLength(2);
    expect(g[0]).toMatchObject({
      id: "a",
      label: "Sprint 3",
      names: ["Team 1 Sprint 3", "Team 2 Sprint 3"],
    });
    expect(g[1]).toMatchObject({ id: "c", label: "Other" });
    expect(g[1]?.names).toBeUndefined();
  });
});
