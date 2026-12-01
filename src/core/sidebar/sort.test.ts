import { describe, expect, it } from "vitest";
import { processModelOf } from "../../../test/support/processFixtures";
import { PROJECT_SLUGS } from "../../../test/fixtures";
import type { Classified, ProcessModel } from "../process/model";
import { categoryRank, sortCards, stateRank, type Sortable } from "./sort";

const FIELD = "custom.priority";

const card = (
  process: ProcessModel,
  type: string,
  state: string,
  extra: { priority?: unknown; id?: number } = {},
): Sortable & { id: number } => {
  const s = process.types.find((t) => t.name === type)!.states.find((x) => x.name === state)!;
  return {
    id: extra.id ?? 0,
    type,
    state,
    category: s.category as Classified,
    fields: extra.priority === undefined ? {} : { [FIELD]: extra.priority },
  };
};

describe("sortCards (019 FR-001)", () => {
  describe.each(PROJECT_SLUGS)("%s", (slug) => {
    const process = processModelOf(slug);
    const type = process.types.find((t) => t.states.length >= 3)!;

    it("follows the category order, then the state's place in the process", () => {
      const cards = [...type.states].reverse().map((s) => card(process, type.name, s.name));
      const sorted = sortCards(cards, process);
      const ranks = sorted.map((c) => [
        categoryRank(c.category),
        stateRank(process, c.type, c.state),
      ]);
      expect(ranks).toEqual([...ranks].sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!));
      expect(sorted).toHaveLength(cards.length);
    });

    it("a state the process does not list goes last in its category", () => {
      const first = type.states[0]!;
      const ghost = { ...card(process, type.name, first.name), state: "not-in-the-process" };
      const known = card(process, type.name, first.name);
      expect(sortCards([ghost, known], process)[0]).toBe(known);
      expect(stateRank(process, type.name, "not-in-the-process")).toBe(type.states.length);
    });
  });

  const process = processModelOf(PROJECT_SLUGS[0]!);
  const type = process.types.find((t) => t.states.length >= 1)!;
  const s0 = type.states[0]!.name;
  const at = (id: number, priority?: unknown) => card(process, type.name, s0, { id, priority });
  const ids = (xs: { id: number }[]) => xs.map((x) => x.id);

  it("priority: numbers ascending, then text, then no value", () => {
    const sorted = sortCards(
      [at(1), at(2, "b"), at(3, 3), at(4, "a"), at(5, 1), at(6, "2")],
      process,
      FIELD,
    );
    expect(ids(sorted)).toEqual([5, 6, 3, 4, 2, 1]);
  });

  it("without a priority field, priority plays no part", () => {
    expect(ids(sortCards([at(1, 3), at(2, 1), at(3, 2)], process))).toEqual([1, 2, 3]);
  });

  it("keeps the input order for equal cards and does not change the input", () => {
    const input = [at(3, 1), at(1, 1), at(2, 1)];
    const copy = [...input];
    expect(ids(sortCards(input, process, FIELD))).toEqual([3, 1, 2]);
    expect(input).toEqual(copy);
  });

  it("state beats priority; category beats state", () => {
    const states = type.states;
    if (states.length < 2) return;
    const a = card(process, type.name, states[1]!.name, { id: 1, priority: 1 });
    const b = card(process, type.name, states[0]!.name, { id: 2, priority: 9 });
    const sorted = sortCards([a, b], process, FIELD);
    const expected =
      categoryRank(a.category) - categoryRank(b.category) ||
      stateRank(process, a.type, a.state) - stateRank(process, b.type, b.state);
    expect(ids(sorted)).toEqual(expected < 0 ? [1, 2] : [2, 1]);
  });

  it("category order: in progress, not started, resolved, unknown, then closed", () => {
    const order = (
      ["Completed", "Unknown", "Resolved", "Proposed", "InProgress", "Removed"] as Classified[]
    ).map((c) => categoryRank(c));
    expect([...order].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(categoryRank("InProgress")).toBeLessThan(categoryRank("Proposed"));
    expect(categoryRank("Unknown")).toBeLessThan(categoryRank("Completed"));
  });
});
