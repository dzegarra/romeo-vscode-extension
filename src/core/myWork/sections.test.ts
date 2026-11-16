import { describe, expect, it } from "vitest";
import { listOf } from "../../../test/support/myWorkFixtures";
import { statusSections } from "./sections";

const sectionsOf = (slug: Parameters<typeof listOf>[0], names?: string[]) =>
  statusSections(listOf(slug, names).groups[0]!.cards.open).map((s) => [
    s.category,
    s.cards.map((c) => c.id),
  ]);

describe("statusSections (004 T023, FR-016)", () => {
  it("Scrum Sprint 2: In progress #24 #32, Not started #28 #33 #48; empty sections dropped", () => {
    expect(sectionsOf("scrum")).toEqual([
      ["InProgress", [24, 32]],
      ["Proposed", [28, 33, 48]],
    ]);
  });

  it("a state the process does not know goes to the Unknown section, last (Custom #52)", () => {
    const sections = sectionsOf("agile-custom");
    expect(sections.at(-1)).toEqual(["Unknown", [52]]);
    expect(sections.map(([c]) => c)).toEqual(expect.arrayContaining(["InProgress", "Unknown"]));
  });

  it("no cards, no sections", () => {
    expect(statusSections([])).toEqual([]);
  });
});
