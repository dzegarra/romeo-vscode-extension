import { describe, expect, it } from "vitest";
import { releaseFixture, type ReleaseProcess } from "../planner/releaseFixture";
import {
  fieldProperty,
  passesFilters,
  type Filter,
  type Filterable,
  type TypesWith,
  changeFilter,
  toggleValue,
  valuesOf,
} from "./filters";

const PROCESSES: ReleaseProcess[] = ["basic", "agile", "scrum", "cmmi"];

const itemsOf = (slug: ReleaseProcess): Filterable[] =>
  releaseFixture(slug).family.map((i) => ({ type: i.type, state: i.state }));

describe.each(PROCESSES)("passesFilters on %s (062/FR-009)", (slug) => {
  const items = itemsOf(slug);
  const first = items[0]!;
  const other = items.find((i) => i.type !== first.type)!;

  it("passes everything with nothing filtering", () => {
    const filters: Filter[] = [{ property: "type", values: [] }];
    expect(items.every((i) => passesFilters(i, filters))).toBe(true);
  });

  it("combines values with OR and properties with AND", () => {
    const filters: Filter[] = [
      { property: "type", values: [first.type, other.type] },
      { property: "state", values: [first.state!] },
    ];
    expect(items.filter((i) => passesFilters(i, filters))).toEqual(
      items.filter((i) => [first.type, other.type].includes(i.type) && i.state === first.state),
    );
  });

  it('matches "None" only for the types that have the field (FR-007)', () => {
    const filters: Filter[] = [{ property: "effort", values: [], none: true }];
    const typesWith: TypesWith = { effort: [first.type.toUpperCase()] };
    expect(items.filter((i) => passesFilters(i, filters, typesWith))).toEqual(
      items.filter((i) => i.type === first.type),
    );
    // Fields not read: nothing is "None".
    expect(items.some((i) => passesFilters(i, filters))).toBe(false);
  });
});

describe("ranges, tags and people", () => {
  const due = fieldProperty("Custom.Due");
  const items: Filterable[] = [
    { type: "A", effort: 5, tags: ["API"], fields: { "Custom.Due": 10 } },
    { type: "A", effort: 8, assignee: { key: "u1", name: "Ana" } },
    { type: "A", effort: 13 },
    { type: "A" },
  ];
  const passing = (filter: Filter): number[] =>
    items.flatMap((item, index) =>
      passesFilters(item, [filter], { effort: ["A"], [due]: ["A"] }) ? [index] : [],
    );

  it("includes both ends, either of which can be empty (FR-008)", () => {
    expect(passing({ property: "effort", values: [], from: 5, to: 8 })).toEqual([0, 1]);
    expect(passing({ property: "effort", values: [], from: 8 })).toEqual([1, 2]);
    expect(passing({ property: "effort", values: [], to: 5 })).toEqual([0]);
    expect(passing({ property: due, values: [], from: 10 })).toEqual([0]);
  });

  it("combines the range, the values and None with OR", () => {
    expect(passing({ property: "effort", values: ["13"], to: 5, none: true })).toEqual([0, 2, 3]);
  });

  it("ignores a From after To", () => {
    expect(passing({ property: "effort", values: [], from: 9, to: 1 })).toEqual([0, 1, 2, 3]);
    expect(passing({ property: "effort", values: ["8"], from: 9, to: 1 })).toEqual([1]);
  });

  it('matches tags without capitals, and "None" for tags and assignee on every type', () => {
    expect(passing({ property: "tags", values: ["api"] })).toEqual([0]);
    expect(passing({ property: "tags", values: [], none: true })).toEqual([1, 2, 3]);
    expect(passing({ property: "assignee", values: ["u1"], none: true })).toEqual([0, 1, 2, 3]);
  });

  it("matches a badge the item has", () => {
    const filter: Filter = { property: "badges", values: ["late"] };
    expect(passesFilters({ type: "A", badges: ["late", "same"] }, [filter])).toBe(true);
    expect(passesFilters({ type: "A" }, [filter])).toBe(false);
  });
});

describe("changeFilter", () => {
  it("adds, changes in place and drops an empty filter; a reversed range stays", () => {
    const tags = changeFilter([], "tags", (old) => toggleValue(old, "api"));
    const two = changeFilter(tags, "effort", (old) => ({ ...old, from: 8, to: 5 }));
    expect(two).toEqual([
      { property: "tags", values: ["api"] },
      { property: "effort", values: [], from: 8, to: 5 },
    ]);
    expect(changeFilter(two, "tags", (old) => toggleValue(old, "api"))).toEqual([two[1]]);
    expect(changeFilter(tags, "state", (old) => old)).toEqual(tags);
    expect(valuesOf(two, "tags")).toEqual(["api"]);
    expect(valuesOf(two, "state")).toEqual([]);
  });
});
