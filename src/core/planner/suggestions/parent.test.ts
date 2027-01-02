import { describe, expect, it } from "vitest";
import type { WorkItem } from "../../myWork/model";
import { plannerFixture } from "../plannerFixture";
import { buildPlannerModel, type PlannerInput } from "../model";
import { findSuggestions } from "./find";

const FIELD = "System.AreaPath";
const ITERATION = "System.IterationPath";

describe.each(["basic", "agile", "scrum", "cmmi"] as const)("the %s fixtures", (slug) => {
  const base = plannerFixture(slug, { kind: "range", start: 0, end: 100_000 });
  const type = (level: "requirement" | "card" | "group"): string => base.levels[level]!.types[0]!;
  const proposed = (name: string, category = "Proposed"): string =>
    base.process.types.find((t) => t.name === name)!.states.find((s) => s.category === category)!
      .name;
  const project = "P";

  // Two planner teams, each with its own area; the release "R1" with one sprint, "R2" next.
  const area = (team: string): string => `${project}\\${team}`;
  const r1 = `${project}\\R1`;
  const r2 = `${project}\\R2`;
  const sprint = `${r1}\\S1`;
  const teams = ["A", "B"].map((name) => ({
    name,
    field: FIELD,
    areas: [{ value: area(name), includeChildren: true }],
    sprints: [{ team: name, path: sprint, name: "S1", start: 10, end: 19 }],
  }));
  const wi = (
    id: number,
    level: "requirement" | "card" | "group",
    more: {
      area?: string;
      iteration?: string;
      parent?: number;
      category?: string;
      title?: string;
    } = {},
  ): WorkItem => ({
    id,
    rev: 1,
    fields: {
      "System.WorkItemType": type(level),
      "System.State": proposed(type(level), more.category),
      "System.Title": more.title ?? `Item ${String(id)}`,
      [FIELD]: more.area ?? area("A"),
      [ITERATION]: more.iteration ?? sprint,
      ...(more.parent === undefined ? {} : { "System.Parent": more.parent }),
    },
  });

  /** `read`: children read for the suggestions only, which the load left out. */
  const find = (items: WorkItem[], scope = items.map((w) => w.id), read: WorkItem[] = []) => {
    const input: PlannerInput = {
      ...base,
      teams,
      tree: [],
      release: { kind: "node", path: r1 },
      items,
      scopeIds: scope,
    };
    const model = buildPlannerModel(input);
    return findSuggestions({
      items: model.items,
      sprints: teams.flatMap((t) => t.sprints),
      today: 10,
      family: { ...input, items: [...items, ...read] },
    }).filter((s) => s.kind === "parent");
  };

  it("gives no card for a Feature shared by planner teams, each in its own area (SC-004)", () => {
    expect(
      find([
        wi(1, "card", { iteration: r1 }),
        wi(2, "requirement", { parent: 1 }),
        wi(3, "requirement", { parent: 1, area: area("B") }),
      ]),
    ).toEqual([]);
  });

  it("offers the parent's area to the open children no planner team owns", () => {
    const items = [
      wi(1, "card", { iteration: r1 }),
      wi(2, "requirement", { parent: 1, area: area("X") }),
      wi(3, "requirement", { parent: 1, area: area("X"), category: "InProgress" }),
      wi(4, "requirement", { parent: 1, area: area("X"), category: "Completed" }),
      wi(5, "requirement", { parent: 1, area: "" }),
    ];
    const [card, ...rest] = find(items);
    expect(rest).toEqual([]);
    expect(card).toMatchObject({ key: "parent:area:1", targetIds: [2, 3, 1], from: 10 });
    expect(card?.options.map((o) => [o.edit, o.impact])).toEqual([
      [{ type: "teamValue", parentId: 1, ids: [2, 3] }, ["Parent mismatches 2 → 0"]],
    ]);
  });

  it("gives no area card when the parent was not read or is not owned either", () => {
    const child = wi(2, "requirement", { parent: 1, area: area("X") });
    expect(find([child])).toEqual([]);
    expect(find([wi(1, "card", { iteration: r1, area: area("Y") }), child])).toEqual([]);
  });

  it("offers the Feature's iteration for the unstarted ones and the part in this release", () => {
    const items = [
      wi(1, "card", { iteration: r2, title: "Search" }),
      wi(2, "requirement", { parent: 1 }),
      wi(3, "requirement", { parent: 1, category: "InProgress" }),
      wi(6, "card", { iteration: r1, title: "Search [R1]" }),
    ];
    const [card] = find(items, [2, 3, 6]);
    expect(card?.key).toBe("parent:release:1");
    expect(card?.options.map((o) => [o.edit, o.impact])).toEqual([
      [
        { type: "toParentIteration", parentId: 1, ids: [2], staying: [3] },
        ["Parent mismatches 2 → 1"],
      ],
      [{ type: "reparent", partId: 6, ids: [2, 3] }, ["Parent mismatches 2 → 0"]],
    ]);
    expect(card?.why).toContain(`#3 (${proposed(type("requirement"), "InProgress")})`);
    // Two equally good parts: none is offered.
    const two = [...items, wi(7, "card", { iteration: r1, title: "Search" })];
    expect(find(two, [2, 3, 6, 7])[0]?.options.map((o) => o.edit.type)).toEqual([
      "toParentIteration",
    ]);
  });

  it("gives no release card for a Feature above the release or on no read iteration", () => {
    const child = wi(2, "requirement", { parent: 1 });
    expect(find([wi(1, "card", { iteration: project }), child])).toEqual([]);
    expect(find([wi(1, "card", { iteration: "" }), child])).toEqual([]);
  });

  it.skipIf(!base.levels.group)(
    "opens the move dialog for a Feature whose Epic is in another release",
    () => {
      const [card] = find([
        wi(8, "group", { iteration: r2 }),
        wi(1, "card", { iteration: r1, parent: 8 }),
      ]);
      expect(card).toMatchObject({
        key: "parent:feature:1",
        options: [],
        secondary: { type: "moveRelease", featureId: 1, target: r2 },
      });
    },
  );

  it.skipIf(!base.levels.group)(
    "gives only the area card for a Feature that is not on the board: its dialog could not open",
    () => {
      const feature = wi(1, "card", { iteration: r1, parent: 8, area: area("X") });
      const cards = find([wi(8, "group", { iteration: r2 })], [8], [feature]);
      expect(cards.map((c) => c.key)).toEqual(["parent:area:8"]);
    },
  );

  it("gives no area card in a recorded plan where no planner team owns anything", () => {
    const input = plannerFixture(slug, { kind: "range", start: 0, end: 100_000 });
    const model = buildPlannerModel(input);
    const cards = findSuggestions({
      items: model.items,
      sprints: input.teams.flatMap((t) => [...t.sprints]),
      today: 0,
      family: { ...input, teams: input.teams.map((t) => ({ ...t, areas: [] })) },
    });
    expect(cards.filter((c) => c.kind === "parent")).toEqual([]);
  });
});
