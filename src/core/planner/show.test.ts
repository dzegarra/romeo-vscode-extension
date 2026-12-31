import { describe, expect, it } from "vitest";
import type { WorkItem } from "../myWork/model";
import { plannerFixture } from "./plannerFixture";
import { releaseNodes } from "./release";
import {
  boardLevelOf,
  notOnBoardText,
  releaseOfIteration,
  showsChain,
  showTarget,
  taskParentOf,
  type BoardItem,
  type ShowTarget,
} from "./show";

const releases = [
  { path: "P", name: "P", depth: 0 },
  { path: "P\\R1", name: "R1", depth: 1 },
  { path: "P\\R10", name: "R10", depth: 1 },
];

describe("releaseOfIteration", () => {
  it("is the deepest node at or above the iteration", () => {
    expect(releaseOfIteration(releases, "P\\R1\\S1")).toEqual({ kind: "node", path: "P\\R1" });
    expect(releaseOfIteration(releases, "p\\r10")).toEqual({ kind: "node", path: "P\\R10" });
    expect(releaseOfIteration(releases, "P\\Other")).toEqual({ kind: "node", path: "P" });
    expect(releaseOfIteration(releases.slice(1), "P")).toBeUndefined();
  });
});

describe("boardLevelOf", () => {
  const items: BoardItem[] = [
    { id: 1, level: "group", outside: true },
    { id: 2, level: "card", outside: true, parentId: 1 },
    { id: 3, level: "requirement", lane: "A", parentId: 2 },
    { id: 4, level: "bug" },
    { id: 5, level: "requirement", lane: "A", outside: true },
    { id: 6, level: "card", lane: "A" },
    { id: 7, level: "group", lane: "A" },
  ];

  it("draws items with a lane, and the boxes around them", () => {
    expect([1, 2, 3, 6].map((id) => boardLevelOf(items, id))).toEqual([
      "group",
      "card",
      "requirement",
      "card",
    ]);
    expect([4, 5, 7, 99].map((id) => boardLevelOf(items, id))).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("shows a chain for requirements and bugs only", () => {
    expect((["requirement", "bug", "card", "group"] as const).map(showsChain)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});

describe.each(["basic", "agile", "scrum", "cmmi"] as const)("%s", (slug) => {
  const input = plannerFixture(slug, { kind: "node", path: "" });
  const nodes = releaseNodes(
    input.tree,
    input.teams.flatMap((t) => [...t.sprints]),
  );
  const team = input.teams.find((t) => t.areas.length > 0 && t.sprints.length > 0)!;
  const type = input.levels.requirement!.types[0]!;
  const state = (category: string): string | undefined =>
    input.process.types.find((t) => t.name === type)?.states.find((s) => s.category === category)
      ?.name;
  const item = (fields: Record<string, unknown>): WorkItem => ({
    id: 9,
    fields: {
      "System.WorkItemType": type,
      "System.State": state("Proposed"),
      "System.IterationPath": team.sprints[0]!.path,
      [team.field]: team.areas[0]!.value,
      ...fields,
    },
  });

  it("finds a release for a team sprint and reads the item", () => {
    expect(releaseOfIteration(nodes, team.sprints[0]!.path)).toBeDefined();
    expect(showTarget(item({}), input)).toMatchObject({
      removed: false,
      planned: true,
      owned: true,
    });
    expect(showTarget(item({ [team.field]: "Elsewhere" }), input).owned).toBe(false);
    const card = { "System.WorkItemType": input.levels.card!.types[0]!, [team.field]: "Elsewhere" };
    expect(showTarget(item(card), input).owned).toBe(true); // drawn around its items, whatever its area
    const removed = state("Removed");
    if (removed) expect(showTarget(item({ "System.State": removed }), input).removed).toBe(true);
  });

  it("replaces a task by its parent, by the task level", () => {
    const task = input.levels.task!.types[0]!;
    expect(taskParentOf(input.levels, item({ "System.WorkItemType": task }))).toBeUndefined();
    expect(
      taskParentOf(input.levels, item({ "System.WorkItemType": task, "System.Parent": 3 })),
    ).toBe(3);
    expect(taskParentOf(input.levels, item({ "System.Parent": 3 }))).toBeNull();
  });
});

describe("notOnBoardText", () => {
  const target: ShowTarget = {
    id: 9,
    iterationPath: "P\\R1",
    removed: false,
    planned: true,
    owned: true,
  };
  const base = "Work item 9 is not on the planner's board";

  it("gives the reason when it is known", () => {
    expect(notOnBoardText(9, undefined, false)).toBe(`${base}.`);
    expect(notOnBoardText(9, { ...target, removed: true }, true)).toBe(`${base}: it is Removed.`);
    expect(notOnBoardText(9, { ...target, iterationPath: "Q\\Later" }, false)).toBe(
      `${base}: its iteration, Later, is in no release the planner can show.`,
    );
    expect(notOnBoardText(9, { ...target, owned: false }, true)).toBe(
      `${base}: it is in an area no planner team owns.`,
    );
    expect(notOnBoardText(9, { ...target, planned: false }, true)).toBe(`${base}.`);
    expect(notOnBoardText(9, target, true)).toBe(`${base}.`);
  });
});
