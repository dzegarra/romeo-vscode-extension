import { describe, expect, it } from "vitest";
import type { CardModel, GroupModel } from "../protocol.ts";
import { applyLevel, levelLabel, nextCollapse, nextExpand, type FoldInput } from "./foldLevels.ts";
import { isTasksOpen } from "./taskLists.ts";

const card = (id: number, tasks = 0): CardModel =>
  ({
    id,
    card: { tasks: { todo: tasks, doing: 0, done: 0, prs: 0 } },
  }) as unknown as CardModel;
const group = (key: string, cards: CardModel[], closed: CardModel[] = []): GroupModel =>
  ({ key, cards, closed }) as unknown as GroupModel;

const input = (groups: GroupModel[], over: Partial<FoldInput> = {}): FoldInput => ({
  groups,
  folds: {},
  compact: [],
  ...over,
});

/** Applies a press to the input, as the page does with the patch. */
const press = (dir: "collapse" | "expand", i: FoldInput): FoldInput => {
  const level = dir === "collapse" ? nextCollapse(i) : nextExpand(i);
  if (!level) throw new Error("disabled");
  const p = applyLevel(level, dir, i);
  return { ...i, ...p, compact: p.compact ?? i.compact, folds: p.folds ?? i.folds };
};

const groups = [group("a", [card(1, 2), card(2)], [card(3, 1)]), group("b", [card(4, 1)])];

describe("fold levels (031 FR-011, FR-012)", () => {
  it("collapses tasks, then cards, then sprints, then is disabled", () => {
    let i = input(groups, { tasksOpen: [1, 4] });
    expect(nextCollapse(i)).toBe("tasks");
    i = press("collapse", i);
    expect(isTasksOpen(1, i)).toBe(false);
    expect(nextCollapse(i)).toBe("cards");
    i = press("collapse", i);
    expect(i.compact).toEqual([1, 2, 3, 4]);
    expect(nextCollapse(i)).toBe("sprints");
    i = press("collapse", i);
    expect(i.folds).toEqual({ "group:a": true, "group:b": true });
    expect(nextCollapse(i)).toBeNull();
  });

  it("expands sprints, then cards, then tasks, then is disabled", () => {
    let i = input(groups, { folds: { "group:a": true, "group:b": true }, compact: [1, 2, 4] });
    expect(nextExpand(i)).toBe("sprints");
    i = press("expand", i);
    expect(i.folds).toEqual({ "group:a": false, "group:b": false });
    expect(nextExpand(i)).toBe("cards");
    i = press("expand", i);
    expect(i.compact).toEqual([]);
    expect(nextExpand(i)).toBe("tasks");
    i = press("expand", i);
    expect([1, 3, 4].map((id) => isTasksOpen(id, i))).toEqual([true, true, true]);
    expect(nextExpand(i)).toBeNull();
  });

  it("cards.ungrouped: no sprint level, and a saved sprint fold does not hide the cards", () => {
    let i = input([group("all", [card(1, 2), card(2)])], { tasksOpen: [1], ungrouped: true });
    i = press("collapse", press("collapse", i));
    expect(i.compact).toEqual([1, 2]);
    expect(nextCollapse(i)).toBeNull();
    const folded = input([group("all", [card(1)])], {
      folds: { "group:all": true },
      compact: [1],
      ungrouped: true,
    });
    expect(nextExpand(folded)).toBe("cards");
  });

  it("judges on visible cards: a closed row hides its cards until opened", () => {
    const g = [group("a", [card(1)], [card(3, 1)])];
    expect(nextCollapse(input(g, { compact: [1], tasksOpen: [3] }))).toBe("sprints");
    const open = input(g, { compact: [1], tasksOpen: [3], folds: { "closed:a": false } });
    expect(nextCollapse(open)).toBe("tasks");
    expect(nextExpand(input(g, { folds: { "closed:a": false } }))).toBe("tasks");
    expect(nextExpand(input(g))).toBeNull();
  });

  it("applies to hidden cards and folded sprints too, and never touches closed rows", () => {
    const i = input(groups, { folds: { "group:a": true, "closed:a": false, "closed:b": true } });
    expect(applyLevel("cards", "collapse", i).compact).toEqual([1, 2, 3, 4]);
    expect(applyLevel("tasks", "expand", i).tasksOpen).toEqual([1, 3, 4]);
    expect(applyLevel("sprints", "expand", i).folds).toEqual({
      "group:a": false,
      "group:b": false,
      "closed:a": false,
      "closed:b": true,
    });
    expect(applyLevel("sprints", "collapse", i).folds).toMatchObject({
      "closed:a": false,
      "closed:b": true,
    });
  });

  it("both buttons are disabled with nothing listed or nothing to do", () => {
    const empty = input([]);
    expect(nextCollapse(empty)).toBeNull();
    expect(nextExpand(empty)).toBeNull();
    const done = input([group("a", [card(1)])]);
    expect(nextExpand(done)).toBeNull();
  });

  it("labels say what the next press does", () => {
    expect(levelLabel("collapse", "tasks")).toBe("Collapse all tasks");
    expect(levelLabel("collapse", "cards")).toBe("Collapse all cards");
    expect(levelLabel("collapse", "sprints")).toBe("Collapse all sprints");
    expect(levelLabel("collapse", null)).toBe("Collapse all");
    expect(levelLabel("expand", "sprints")).toBe("Expand all sprints");
    expect(levelLabel("expand", "cards")).toBe("Expand all cards");
    expect(levelLabel("expand", "tasks")).toBe("Expand all tasks");
    expect(levelLabel("expand", null)).toBe("Expand all");
  });
});
