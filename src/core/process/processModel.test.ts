import { describe, expect, it } from "vitest";
import type { ListAnswer, ProcessWorkItemType, TypeCategory } from "../answers";
import { PROJECT_SLUGS, projectAnswer } from "../../../test/fixtures";
import { processModelOf, typeStatesOf } from "../../../test/support/processFixtures";
import {
  buildProcessModel,
  fallbackTypeNames,
  firstInProgressState,
  typeInfo,
} from "./processModel";

describe("buildProcessModel (002/FR-004, FR-006, FR-008, FR-009)", () => {
  it.each(PROJECT_SLUGS)(
    "%s: types with colours, icons and states; same states as the project API",
    (slug) => {
      const model = processModelOf(slug);
      expect(model.types.length).toBeGreaterThan(3);
      for (const t of model.types) {
        expect(t.color).toMatch(/^[0-9A-Fa-f]{6}$/);
        if (model.hiddenTypes.includes(t.name)) continue;
        // The visible states equal those of the light project endpoint (API-PROC-8), in order.
        let projectStates;
        try {
          projectStates = typeStatesOf(slug, t.name);
        } catch {
          continue; // a type the project API did not answer for
        }
        expect(t.states.map((s) => [s.name, s.category])).toEqual(
          projectStates.map((s) => [s.name, s.category]),
        );
      }
    },
  );

  it("states in process order (API-PROC-9): Scrum PBI", () => {
    const pbi = processModelOf("scrum").types.find(
      (t) => t.states.length === 5 && t.states[1]?.category === "Proposed",
    );
    expect(pbi?.states.map((s) => s.category)).toEqual([
      "Proposed",
      "Proposed",
      "InProgress",
      "Completed",
      "Removed",
    ]);
  });

  it("hidden states are left out (API-PROCX-7, API-PROCX-17)", () => {
    const model = processModelOf("scrum-custom");
    const onlyDoneRemoved = model.types.filter(
      (t) => t.states.map((s) => s.category).join() === "Completed,Removed",
    );
    expect(onlyDoneRemoved).toHaveLength(1);
  });

  it("a disabled type is kept and marked (API-PROCX-9)", () => {
    const disabled = processModelOf("agile-custom").types.filter((t) => t.disabled);
    expect(disabled).toHaveLength(1);
    expect(disabled[0]!.states.length).toBeGreaterThan(0);
  });

  it("bug types and hidden types from the categories (FR-003, FR-008)", () => {
    const basic = processModelOf("basic");
    expect(basic.bugTypes).toHaveLength(1);
    expect(basic.hiddenTypes.length).toBeGreaterThan(3);
  });

  it("types are found by name without case", () => {
    const model = processModelOf("agile");
    const first = model.types[0]!;
    expect(typeInfo(model, first.name.toUpperCase())).toBe(first);
  });

  it("fallback: built from the project API states per type when the process API is refused (T007)", () => {
    const categories = projectAnswer<ListAnswer<TypeCategory>>(
      "agile",
      "workitemtypecategories.json",
    ).value;
    const names = fallbackTypeNames(categories);
    const typeStates = Object.fromEntries(names.map((n) => [n, typeStatesOf("agile", n)]));
    const fallback = buildProcessModel({ categories, typeStates });
    const full = processModelOf("agile");
    for (const t of fallback.types)
      expect(t.states).toEqual(
        typeInfo(full, t.name)?.states.map(({ name, category, color }) => ({
          name,
          category,
          color,
        })),
      );
    expect(fallback.bugTypes).toEqual(full.bugTypes);
  });

  it("a state with an unknown category is ignored, not guessed", () => {
    const t: ProcessWorkItemType = {
      referenceName: "X.Type",
      name: "Some type",
      customization: "custom",
      states: [
        { id: "1", name: "A", stateCategory: "Proposed" },
        { id: "2", name: "B", stateCategory: "SomethingNew" },
      ],
    };
    expect(
      buildProcessModel({ categories: [], processTypes: [t] }).types[0]!.states.map((s) => s.name),
    ).toEqual(["A"]);
  });
});

describe("firstInProgressState (010 check V1, research R3; API-PROC-9)", () => {
  // Expected fixture values only: the code under test names no type or state.
  const first = (slug: Parameters<typeof processModelOf>[0], type: string) => {
    const t = typeInfo(processModelOf(slug), type);
    if (!t) throw new Error(`no type ${type} in ${slug}`);
    return firstInProgressState(t)?.name;
  };

  it.each([
    ["basic", "Issue", "Doing"],
    ["agile", "User Story", "Active"],
    ["agile", "Bug", "Active"],
    ["scrum", "Product Backlog Item", "Committed"],
    ["scrum", "Bug", "Committed"],
    ["cmmi", "Requirement", "Active"],
    ["cmmi", "Bug", "Active"],
    ["agile-custom", "User Story", "Active"],
    ["agile-custom", "Spike", "Active"],
  ] as const)("%s %s → %s", (slug, type, expected) => {
    expect(first(slug, type)).toBe(expected);
  });

  it("the custom In Review comes after the first InProgress state (Agile Custom User Story)", () => {
    const t = typeInfo(processModelOf("agile-custom"), "User Story")!;
    const names = t.states.filter((s) => s.category === "InProgress").map((s) => s.name);
    expect(names[0]).toBe("Active");
    expect(names).toContain("In Review");
  });

  it.each(["basic", "agile", "scrum", "cmmi", "agile-custom"] as const)(
    "%s: every type keeps the order of the answer",
    (slug) => {
      const answer = projectAnswer<ListAnswer<ProcessWorkItemType>>(
        slug,
        "process-workitemtypes.json",
      ).value;
      const model = processModelOf(slug);
      for (const a of answer) {
        const t = typeInfo(model, a.name)!;
        const hidden = new Set(
          (a.states ?? []).filter((s) => s.hidden).map((s) => s.name.toLowerCase()),
        );
        const expected = [...(a.states ?? [])]
          .filter((s) => !hidden.has(s.name.toLowerCase()))
          .sort((x, y) => (x.order ?? 0) - (y.order ?? 0))
          .map((s) => s.name);
        expect(t.states.map((s) => s.name)).toEqual([...new Set(expected)]);
      }
    },
  );

  it("a type with no InProgress state has none", () => {
    expect(firstInProgressState({ states: [{ name: "a", category: "Proposed" }] })).toBeUndefined();
  });
});
