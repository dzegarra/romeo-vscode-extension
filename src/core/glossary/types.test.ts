import { describe, expect, it } from "vitest";
import { PROJECT_SLUGS } from "../../../test/fixtures";
import { processModelOf, teamBacklogOf } from "../../../test/support/processFixtures";
import { glossaryTypes } from "./types";

describe("glossaryTypes (030/FR-006)", () => {
  it.each(PROJECT_SLUGS)("%s: every type, states in process order, hidden last", (slug) => {
    const process = processModelOf(slug);
    const types = glossaryTypes(process, teamBacklogOf(slug));
    expect(types).toHaveLength(process.types.length);
    for (const t of types) {
      const src = process.types.find((p) => p.name === t.name);
      expect(t.states).toEqual(
        src?.states.map((s) => ({
          name: s.name,
          category: s.category,
          ...(s.color ? { color: s.color } : {}),
        })),
      );
      expect(t.referenceName).toBe(src?.referenceName);
      expect(t.color).toBe(src?.color);
    }
    const flags = types.map((t) => t.hidden || t.disabled);
    expect(flags).toEqual([...flags].sort((a, b) => Number(a) - Number(b)));
  });

  it.each(PROJECT_SLUGS)("%s: level is the first team's level of the type", (slug) => {
    const team = teamBacklogOf(slug);
    const types = glossaryTypes(processModelOf(slug), team);
    const withLevel = types.filter((t) => t.level !== undefined);
    expect(withLevel.length).toBeGreaterThan(0);
    for (const l of team.levels) {
      for (const name of l.types) expect(types.find((t) => t.name === name)?.level).toBe(l.name);
    }
  });

  it("without a team there is no level", () => {
    expect(glossaryTypes(processModelOf("basic")).every((t) => t.level === undefined)).toBe(true);
  });
});
