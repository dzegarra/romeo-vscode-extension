import { describe, expect, it } from "vitest";
import type { PlannerItem } from "./items";
import { arrowKind, buildLinks, pairKey, relatedLinks } from "./links";
import { buildPlannerModel } from "./model";
import { plannerFixture } from "./plannerFixture";

const item = (id: number, extra: Partial<PlannerItem> = {}) => ({
  id,
  level: "requirement" as const,
  outside: false,
  predecessorIds: [] as number[],
  successorIds: [] as number[],
  relatedIds: [] as number[],
  ...extra,
});

describe("Related lines between drawn cards (034 FR-001)", () => {
  it("each pair once, whichever end holds the link, sorted", () => {
    const items = [item(3, { relatedIds: [1] }), item(1, { relatedIds: [3, 2] }), item(2)];
    expect(relatedLinks(items)).toEqual([
      { a: 1, b: 2 },
      { a: 1, b: 3 },
    ]);
  });

  it("not to an outside item, a card of another level, a missing one, or itself", () => {
    const items = [
      item(1, { relatedIds: [2, 3, 4, 1, 99] }),
      item(2, { outside: true }),
      item(3, { level: "card" }),
      item(4, { level: "bug" }),
    ];
    expect(relatedLinks(items)).toEqual([{ a: 1, b: 4 }]);
  });

  it("a pair that is a dependency is drawn as the arrow only", () => {
    const items = [
      item(1, { relatedIds: [2], successorIds: [2] }),
      item(2, { predecessorIds: [1] }),
    ];
    expect(relatedLinks(items)).toEqual([]);
  });

  it("duplicate links are never drawn", () => {
    const items = [item(1, { duplicateIds: [2] }), item(2, { duplicateIds: [1] })];
    expect(relatedLinks(items)).toEqual([]);
  });

  it("pairKey ignores the direction", () => {
    expect(pairKey(5, 2)).toBe(pairKey(2, 5));
  });
});

describe("Related links of the four processes' fixtures", () => {
  for (const [slug, path] of [
    ["scrum", "My Scrum project"],
    ["agile", "My Agile Project"],
    ["basic", "My basic project"],
    ["cmmi", "My CMMI project"],
  ] as const) {
    it(`${slug}: only pairs of drawn cards, a < b, none that is a dependency`, () => {
      const model = buildPlannerModel(plannerFixture(slug, { kind: "node", path }));
      const drawn = new Set(
        model.items
          .filter((i) => !i.outside && (i.level === "requirement" || i.level === "bug"))
          .map((i) => i.id),
      );
      for (const { a, b } of relatedLinks(model.items)) {
        expect(a).toBeLessThan(b);
        expect(drawn.has(a) && drawn.has(b)).toBe(true);
      }
    });
  }
});

describe("dependency arrows by the days of the sprints (032 FR-009)", () => {
  const placed = (
    id: number,
    from: number | undefined,
    to: number | undefined,
    extra: Partial<PlannerItem> = {},
  ) => ({ ...item(id, extra), open: extra.open ?? true, from, to });

  it("earlier on or before the start, same on overlap, late otherwise", () => {
    const succ = { open: true, from: 28, to: 42 };
    expect(arrowKind({ open: true, from: 0, to: 14 }, succ)).toBe("earlier");
    expect(arrowKind({ open: true, from: 14, to: 28 }, succ)).toBe("earlier");
    expect(arrowKind({ open: true, from: 21, to: 35 }, succ)).toBe("same");
    expect(arrowKind({ open: true, from: 28, to: 42 }, succ)).toBe("same");
    expect(arrowKind({ open: true, from: 42, to: 56 }, succ)).toBe("late");
  });

  it("across cadences: a 2-week predecessor ending after a 3-week successor starts is late", () => {
    // Successor: 3-week sprint days 14..35; predecessor: 2-week sprint days 35..49 starts when it ends
    expect(arrowKind({ open: true, from: 35, to: 49 }, { open: true, from: 14, to: 35 })).toBe(
      "late",
    );
    // A 2-week predecessor 7..21 overlaps the 3-week successor 14..35: same
    expect(arrowKind({ open: true, from: 7, to: 21 }, { open: true, from: 14, to: 35 })).toBe(
      "same",
    );
  });

  it("done predecessor is earlier; no days gives unplanned or toUnplanned", () => {
    expect(arrowKind({ open: false, from: 99, to: 120 }, { open: true, from: 0, to: 14 })).toBe(
      "earlier",
    );
    expect(arrowKind({ open: true }, { open: true, from: 0, to: 14 })).toBe("unplanned");
    expect(arrowKind({ open: true }, { open: true })).toBe("unplanned");
    expect(arrowKind({ open: true, from: 0, to: 14 }, { open: true })).toBe("toUnplanned");
  });

  it("lists a pair once, whichever side holds the link, and rolls up per Feature", () => {
    const items = [
      placed(1, 35, 49, { parentId: 10, successorIds: [2] }),
      placed(2, 14, 35, { parentId: 20, predecessorIds: [1] }),
      placed(3, 0, 14, { parentId: 10, successorIds: [4] }),
      placed(4, 14, 28, { parentId: 20, predecessorIds: [3, 4] }),
      placed(5, undefined, undefined, { parentId: 10, successorIds: [1] }),
    ];
    const links = buildLinks(items);
    expect(links.arrows).toEqual([
      { from: 1, to: 2, kind: "late" },
      { from: 3, to: 4, kind: "earlier" },
      { from: 5, to: 1, kind: "unplanned" },
    ]);
    expect(links.featureArrows).toEqual([{ from: 10, to: 20, count: 2, worst: "late" }]);
  });

  it("bugs are drawn but never rolled up; a done bug as successor is quiet; outside ends count", () => {
    const items = [
      placed(1, 35, 49, { parentId: 10, successorIds: [3] }),
      placed(2, 0, 14, { level: "bug", parentId: 20, predecessorIds: [1] }),
      placed(3, 0, 14, { level: "bug", open: false, parentId: 20 }),
      placed(4, 0, 14, { outside: true, successorIds: [1] }),
    ];
    const links = buildLinks(items);
    expect(links.arrows).toEqual([
      { from: 1, to: 2, kind: "late" },
      { from: 1, to: 3, kind: "earlier" },
      { from: 4, to: 1, kind: "earlier" },
    ]);
    expect(links.featureArrows).toEqual([]);
  });

  it("lists the Related links that are not dependencies", () => {
    const items = [
      placed(1, 0, 14, { successorIds: [2], relatedIds: [2, 3] }),
      placed(2, 14, 28),
      placed(3, 0, 14, { relatedIds: [1] }),
    ];
    expect(buildLinks(items).related).toEqual([{ a: 1, b: 3 }]);
  });
});

describe("lines of an item on the release iteration (060 FR-013)", () => {
  it("look as for an item with no sprint", () => {
    const whole = { open: true, from: 0, to: 100, wholeRelease: true as const };
    const sprint = { open: true, from: 10, to: 20 };
    expect(arrowKind(whole, sprint)).toBe("unplanned");
    expect(arrowKind(sprint, whole)).toBe("toUnplanned");
    expect(arrowKind({ ...whole, open: false }, sprint)).toBe("earlier");
  });
});
