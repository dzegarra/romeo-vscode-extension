import { describe, expect, it } from "vitest";
import { projectAnswer } from "../../../test/fixtures";
import { breadcrumb, missingAncestors } from "./breadcrumbs";
import type { WorkItem } from "./model";

const itemsOf = (slug: "agile" | "agile-custom") =>
  new Map(projectAnswer<{ value: WorkItem[] }>(slug, "workitems.json").value.map((w) => [w.id, w]));

describe("breadcrumb (004/FR-008)", () => {
  it("Agile #12: Epic #10 › Feature #11", () => {
    const items = itemsOf("agile");
    expect(breadcrumb(items.get(12)!, items).map((c) => [c.type, c.id])).toEqual([
      ["Epic", 10],
      ["Feature", 11],
    ]);
  });

  it("through a custom level: Initiative #57 › Epic #49 › Feature #50 (Agile Custom #51)", () => {
    const items = itemsOf("agile-custom");
    expect(breadcrumb(items.get(51)!, items).map((c) => c.id)).toEqual([57, 49, 50]);
  });

  it("stops silently at a parent that was not read", () => {
    const items = itemsOf("agile");
    items.delete(10);
    expect(breadcrumb(items.get(12)!, items).map((c) => c.id)).toEqual([11]);
    expect(missingAncestors(items)).toEqual([10]);
  });

  it("a cycle does not loop", () => {
    const a: WorkItem = { id: 1, fields: { "System.Parent": 2 } };
    const b: WorkItem = { id: 2, fields: { "System.Parent": 1 } };
    expect(
      breadcrumb(
        a,
        new Map([
          [1, a],
          [2, b],
        ]),
      ).map((c) => c.id),
    ).toEqual([2]);
  });
});
