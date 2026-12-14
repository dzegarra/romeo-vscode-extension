import { describe, expect, it } from "vitest";
import type { PlannerItem } from "./items";
import { buildPlannerModel } from "./model";
import { RELEASE_NODE, releaseNodeFixture } from "./plannerFixture";
import { badgeLevel, cardBadges, dependencyBadge, hasError, itemBadges, sortBadges } from "./risks";

const item = (
  id: number,
  from: number,
  to: number,
  extra: Partial<PlannerItem> = {},
): PlannerItem => ({
  id,
  rev: 1,
  type: "T",
  title: "t",
  state: "s",
  level: "requirement",
  tone: "new",
  open: true,
  iterationPath: "P",
  from,
  to,
  outside: false,
  predecessorIds: [],
  successorIds: [],
  ...extra,
});

describe("dependencyBadge (PLANNER-14 by dates, FR-009)", () => {
  it("late: the predecessor comes after; same: the sprints share a day; before: nothing", () => {
    expect(dependencyBadge({ from: 20, to: 30 }, { from: 10, to: 20 })).toBe("late");
    expect(dependencyBadge({ from: 10, to: 20 }, { from: 10, to: 20 })).toBe("same");
    expect(dependencyBadge({ from: 15, to: 25 }, { from: 10, to: 20 })).toBe("same");
    expect(dependencyBadge({ from: 0, to: 10 }, { from: 10, to: 20 })).toBeUndefined();
    expect(dependencyBadge({}, { from: 10, to: 20 })).toBeUndefined();
  });
});

describe("itemBadges", () => {
  const pred = item(1, 20, 30);
  const byId = new Map([[1, pred]]);
  it("an open requirement after its predecessor is late; a bug can only be late", () => {
    expect(itemBadges(item(2, 10, 20, { predecessorIds: [1] }), byId)).toEqual(["late"]);
    expect(itemBadges(item(2, 20, 30, { predecessorIds: [1], level: "bug" }), byId)).toEqual([]);
    expect(itemBadges(item(2, 20, 30, { predecessorIds: [1] }), byId)).toEqual(["same"]);
  });
  it("a done predecessor, a done item and an outside item give nothing", () => {
    const done = new Map([[1, { ...pred, open: false }]]);
    expect(itemBadges(item(2, 10, 20, { predecessorIds: [1] }), done)).toEqual([]);
    expect(itemBadges(item(2, 10, 20, { predecessorIds: [1], open: false }), byId)).toEqual([]);
    expect(itemBadges(item(2, 10, 20, { predecessorIds: [1], outside: true }), byId)).toEqual([]);
  });
  it("a sprint that is not the team's gives sprint", () => {
    expect(itemBadges(item(2, 10, 20, { foreignSprint: true }), byId)).toEqual(["sprint"]);
  });
});

describe("badge order", () => {
  it("worst first, once each; only late is an error", () => {
    expect(sortBadges(["same", "late", "sprint", "late"])).toEqual(["late", "sprint", "same"]);
    expect(cardBadges([["same"], ["late", "same"]])).toEqual(["late", "same"]);
    expect(hasError(["sprint"])).toBe(false);
    expect(badgeLevel("late")).toBe("error");
  });
});

const pbi = (id: number, area: string, iteration: string, extra: Record<string, unknown> = {}) => ({
  id,
  rev: 1,
  fields: {
    "System.Title": `PBI ${id}`,
    "System.WorkItemType": "Product Backlog Item",
    "System.State": "New",
    "System.AreaPath": `My Scrum project\\${area}`,
    "System.IterationPath": iteration,
    ...extra,
  },
});

describe("dependency badge with a release-node team (050)", () => {
  it("a UX successor of a Team B predecessor on the node: the predecessor has no days, no badge", () => {
    const input = releaseNodeFixture();
    const ux = pbi(9001, "UX", RELEASE_NODE, {});
    const other = pbi(9002, "Team B", RELEASE_NODE);
    const m = buildPlannerModel({
      ...input,
      items: [
        {
          ...ux,
          relations: [
            {
              rel: "System.LinkTypes.Dependency-Reverse",
              url: "https://x/_apis/wit/workItems/9002",
            },
          ],
        },
        other,
      ],
      scopeIds: [9001, 9002],
    } as never);
    expect(m.items.find((i) => i.id === 9001)?.badges).toEqual([]);
  });
  it("same: a UX predecessor on the node and a Team B successor in a sprint inside it share days", () => {
    const input = releaseNodeFixture();
    const ux = pbi(9001, "UX", RELEASE_NODE);
    const b = pbi(9002, "Team B", "My Scrum project\\Release 1\\B Sprint 1");
    const m = buildPlannerModel({
      ...input,
      items: [
        ux,
        {
          ...b,
          relations: [
            {
              rel: "System.LinkTypes.Dependency-Reverse",
              url: "https://x/_apis/wit/workItems/9001",
            },
          ],
        },
      ],
      scopeIds: [9001, 9002],
    } as never);
    expect(m.items.find((i) => i.id === 9002)?.badges).toContain("same");
  });
});
