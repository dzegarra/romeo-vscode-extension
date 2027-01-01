import { describe, expect, it } from "vitest";
import { processModelOf } from "../../../test/support/processFixtures";
import { parseDay } from "../planner/dates";
import { releaseFixture, type ReleaseProcess } from "../planner/releaseFixture";
import { chipText, propertyValues, searchValues, tickedFirst, workflowOrder } from "./filterValues";
import { fieldProperty, type Filterable } from "./filters";

const PROCESSES: ReleaseProcess[] = ["basic", "agile", "scrum", "cmmi"];

describe.each(PROCESSES)("propertyValues on %s (062/FR-005)", (slug) => {
  const items: Filterable[] = releaseFixture(slug).family.map((i) => ({
    type: i.type,
    state: i.state,
  }));
  const types = processModelOf(slug).types;

  it("lists the states in workflow order, with counts and no None", () => {
    const order = workflowOrder(types.map((t) => t.states.map((s) => s.name)));
    const { rows, none } = propertyValues(items, "state", { order });
    expect(none).toBeUndefined();
    expect(rows.map((r) => order.indexOf(r.key))).toEqual(
      rows.map((r) => order.indexOf(r.key)).sort((a, b) => a - b),
    );
    expect(rows.reduce((sum, r) => sum + r.count, 0)).toBe(items.length);
  });

  it("lists the types in the order given, a ticked one with no item at 0", () => {
    const order = [...new Set(items.map((i) => i.type))].reverse();
    const { rows } = propertyValues(items, "type", { order, ticked: ["Gone"] });
    expect(rows.map((r) => r.key)).toEqual([...order, "Gone"]);
    expect(rows.at(-1)!.count).toBe(0);
  });
});

describe("workflowOrder", () => {
  it("keeps each list's order", () => {
    expect(
      workflowOrder([
        ["a", "c"],
        ["a", "b", "c", "d"],
      ]),
    ).toEqual(["a", "b", "c", "d"]);
  });
});

describe("values", () => {
  const ana = { key: "1", name: "Ana", signIn: "ana@a.test" };
  const other = { key: "2", name: "Ana", signIn: "ana@b.test" };
  const bo = { key: "3", name: "Bo", signIn: "bo@a.test" };

  it("tells apart two people of one name by the sign-in name", () => {
    const items = [bo, ana, other, ana].map((assignee) => ({ type: "A", assignee }));
    const { rows, none } = propertyValues([...items, { type: "A" }], "assignee");
    expect(rows).toEqual([
      { key: "1", label: "Ana", count: 2, detail: "ana@a.test" },
      { key: "2", label: "Ana", count: 1, detail: "ana@b.test" },
      { key: "3", label: "Bo", count: 1 },
    ]);
    expect(none).toBe(1);
  });

  it("has one row for tags that differ in capitals, counted once per item", () => {
    const items = [
      { type: "A", tags: ["Web", "web"] },
      { type: "A", tags: ["WEB", "api"] },
    ];
    expect(propertyValues(items, "tags").rows).toEqual([
      { key: "api", label: "api", count: 1 },
      { key: "web", label: "Web", count: 2 },
    ]);
  });

  it("sorts numbers from the lowest and counts None only where the type has the field", () => {
    const points = fieldProperty("Custom.Points");
    const items = [
      { type: "A", fields: { "Custom.Points": 10 } },
      { type: "A", fields: { "Custom.Points": 2 } },
      { type: "A" },
      { type: "B" },
    ];
    const values = propertyValues(items, points, { typesWith: { [points]: ["A"] } });
    expect(values.rows.map((r) => r.key)).toEqual(["2", "10"]);
    expect(values.none).toBe(1);
  });

  it("puts the ticked ones first and searches without capitals and accents", () => {
    const rows = [
      { key: "a", label: "Álpha", count: 1 },
      { key: "b", label: "Beta", count: 1 },
    ];
    expect(tickedFirst(rows, ["b"]).map((r) => r.key)).toEqual(["b", "a"]);
    expect(searchValues(rows, "ALP").map((r) => r.key)).toEqual(["a"]);
  });
});

describe("chipText (062/FR-017)", () => {
  const rows = ["api", "web", "ui", "db", "x"].map((t) => ({ key: t, label: t, count: 1 }));
  const day = (iso: string): number => parseDay(iso)!;

  it("shows two values and how many more, in the rows' order, and all in full", () => {
    const filter = { property: "tags" as const, values: ["x", "web", "api", "ui", "db"] };
    expect(chipText("Tags", "values", filter, rows)).toEqual({
      text: "Tags: api, web +3",
      full: "Tags: api, web, ui, db, x",
    });
  });

  it("writes ranges and None", () => {
    const effort = (more: object) =>
      chipText("Effort", "number", { property: "effort", values: [], ...more }, [])?.text;
    expect(effort({ from: 5, to: 8 })).toBe("Effort: 5–8");
    expect(effort({ from: 5 })).toBe("Effort: from 5");
    expect(effort({ to: 8, none: true })).toBe("Effort: to 8, None");
    expect(effort({ from: 8, to: 5 })).toBeUndefined();
    const due = { property: fieldProperty("Custom.Due"), values: [], to: day("2026-03-12") };
    expect(chipText("Target Date", "date", due, [])?.text).toBe("Target Date: until 12 Mar");
  });
});
