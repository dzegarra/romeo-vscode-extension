import { describe, expect, it } from "vitest";
import { uniqueSprintLabels } from "./sprintLabels";

const sp = (path: string) => ({ path, name: path.split("\\").pop() ?? path });
const labelsOf = (...paths: string[]) => {
  const m = uniqueSprintLabels(paths.map(sp));
  return paths.map((p) => m.get(p.toLowerCase()));
};

describe("uniqueSprintLabels (046/FR-004)", () => {
  it("colliding leaf names get the parent segment", () => {
    expect(labelsOf("A\\R1\\Sprint 6", "A\\R2\\Sprint 6")).toEqual([
      "R1 / Sprint 6",
      "R2 / Sprint 6",
    ]);
  });

  it("grows until the ends differ", () => {
    expect(labelsOf("A\\X\\R1\\Sprint 6", "A\\Y\\R1\\Sprint 6")).toEqual([
      "X / R1 / Sprint 6",
      "Y / R1 / Sprint 6",
    ]);
  });

  it("the same path twice is one sprint with its plain name", () => {
    const m = uniqueSprintLabels([sp("A\\R1\\Sprint 6"), sp("A\\R1\\Sprint 6")]);
    expect([...m]).toEqual([["a\\r1\\sprint 6", "Sprint 6"]]);
  });

  it("different leaf names keep their plain names", () => {
    expect(labelsOf("A\\Team 1 Sprint 3", "A\\Team 2 Sprint 3")).toEqual([
      "Team 1 Sprint 3",
      "Team 2 Sprint 3",
    ]);
  });

  it("compares without case", () => {
    const m = uniqueSprintLabels([
      sp("A\\r1\\Sprint 6"),
      sp("a\\R1\\sprint 6"),
      sp("A\\R2\\SPRINT 6"),
    ]);
    expect(m.size).toBe(2);
    expect(m.get("a\\r2\\sprint 6")).toBe("R2 / SPRINT 6");
    expect(m.get("a\\r1\\sprint 6")).toMatch(/^r1 \/ sprint 6$/i);
  });
});
