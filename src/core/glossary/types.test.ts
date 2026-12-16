import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS } from "../../../test/fixtures";
import { processModelOf } from "../../../test/support/processFixtures";
import { glossaryTypes, statesByCategory } from "./types";
import type { GlossaryType } from "./model";

describe("glossaryTypes (030/FR-006)", () => {
  it.each(PROJECT_SLUGS)("%s: every type, states in process order, hidden last", (slug) => {
    const process = processModelOf(slug);
    const types = glossaryTypes(process);
    expect(types).toHaveLength(process.types.length);
    for (const t of types) {
      const src = process.types.find((p) => p.name === t.name);
      expect(t.states).toEqual(
        src?.states.map((s) => ({
          name: s.name,
          category: s.category,
          ...(s.color ? { color: s.color } : {}),
          ...(s.categoryOverridden ? { categoryOverridden: true } : {}),
        })),
      );
      expect(t.referenceName).toBe(src?.referenceName);
      expect(t.color).toBe(src?.color);
    }
    const flags = types.map((t) => t.hidden || t.disabled);
    expect(flags).toEqual([...flags].sort((a, b) => Number(a) - Number(b)));
  });
});

describe("statesByCategory (053/FR-004)", () => {
  it("Scrum PBI: New and Approved under one Proposed group, no Resolved", () => {
    const types = glossaryTypes(processModelOf("scrum"));
    const pbi = types.find((t) => t.states.length === 5 && t.states[1]?.category === "Proposed")!;
    const groups = statesByCategory(pbi);
    expect(groups.map((g) => g.category)).toEqual([
      "Proposed",
      "InProgress",
      "Completed",
      "Removed",
    ]);
    expect(groups[0]!.states).toHaveLength(2);
  });

  it("orders the categories, keeps the process order within and shows a moved state where it is now", () => {
    const t: GlossaryType = {
      name: "X",
      hidden: false,
      disabled: false,
      states: [
        { name: "Gone", category: "Removed" },
        { name: "Done", category: "Completed" },
        { name: "Ready", category: "Completed", categoryOverridden: true },
        { name: "New", category: "Proposed" },
      ],
    };
    expect(statesByCategory(t)).toEqual([
      { category: "Proposed", states: [{ name: "New", category: "Proposed" }] },
      {
        category: "Completed",
        states: [
          { name: "Done", category: "Completed" },
          { name: "Ready", category: "Completed", categoryOverridden: true },
        ],
      },
      { category: "Removed", states: [{ name: "Gone", category: "Removed" }] },
    ]);
  });
});
