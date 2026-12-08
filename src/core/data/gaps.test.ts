import { describe, expect, it } from "vitest";
import { gaps } from "./gaps";
import type { WorkItemRow } from "./types";

const row = (id: number, fields: string[], relations?: boolean): WorkItemRow => ({
  key: `o:${id}`,
  id,
  project: "P",
  rev: 1,
  fields: {},
  fieldsRead: Object.fromEntries(fields.map((f) => [f, 1])),
  relations: relations ? [] : undefined,
});

describe("gaps (036/FR-003)", () => {
  it("reads missing ids and held ids missing a field", () => {
    const held = new Map([
      [1, row(1, ["a", "b"])],
      [2, row(2, ["a"])],
    ]);
    expect(gaps(held, [1, 2, 3], ["a", "b"], false)).toEqual([
      { ids: [2, 3], shape: { fields: ["a", "b"] } },
    ]);
  });

  it("reads nothing when everything is held", () => {
    expect(gaps(new Map([[1, row(1, ["a"])]]), [1], ["a"], false)).toEqual([]);
  });

  it("uses expand relations when relations are wanted, and only for items without them", () => {
    const held = new Map([
      [1, row(1, ["a"], true)],
      [2, row(2, ["a"])],
    ]);
    expect(gaps(held, [1, 2], ["a"], true)).toEqual([{ ids: [2], shape: { expand: "relations" } }]);
  });

  it("splits in batches of 200 and de-duplicates ids", () => {
    const ids = Array.from({ length: 450 }, (_, i) => i + 1);
    const reads = gaps(new Map(), [...ids, 1, 2], ["a"], false);
    expect(reads.map((r) => r.ids.length)).toEqual([200, 200, 50]);
  });
});
