import { describe, expect, it } from "vitest";
import {
  backlogChoices,
  linkWorkItemRows,
  parseTypedId,
  pullRequestChoices,
  taskChoices,
  uniqueChoices,
  type ListedItem,
} from "./linkChoices";

describe("uniqueChoices", () => {
  it("keeps the order of the lists and offers each id once", () => {
    const mine = [{ id: 1 }, { id: 2 }];
    const reviews = [{ id: 2 }, { id: 3 }];
    expect(uniqueChoices([mine, reviews], [])).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
  });

  it("leaves out what is already linked", () => {
    expect(uniqueChoices([[{ id: 1 }, { id: 2 }]], [1])).toEqual([{ id: 2 }]);
  });
});

describe("parseTypedId", () => {
  it("reads a number with or without the hash", () => {
    expect(parseTypedId("1234")).toBe(1234);
    expect(parseTypedId(" #1234 ")).toBe(1234);
  });

  it("rejects anything else", () => {
    expect(parseTypedId("")).toBeUndefined();
    expect(parseTypedId("12a")).toBeUndefined();
    expect(parseTypedId("-5")).toBeUndefined();
  });
});

describe("pullRequestChoices", () => {
  const pr = (id: number) => ({
    id,
    repoId: "r",
    title: `PR ${String(id)}`,
    sourceBranch: `b/${String(id)}`,
  });
  it("offers mine, then the ones I review, once each, minus the linked", () => {
    expect(pullRequestChoices([pr(1), pr(2)], [pr(2), pr(3), pr(4)], [1, 4])).toEqual([
      pr(2),
      pr(3),
    ]);
  });
  it("offers nothing when there is no pull request", () => {
    expect(pullRequestChoices([], [], [])).toEqual([]);
  });
});

describe("linkWorkItemRows", () => {
  const task = (id: number) => ({ id, title: `Task ${String(id)}`, type: "Leaf" });
  const top = (id: number) => ({ id, title: `Item ${String(id)}`, type: "Mid" });

  it("offers the tasks of the PR work items before the list, each once, without the linked ones", () => {
    const rows = linkWorkItemRows({
      typed: "",
      near: [task(2), task(3)],
      list: [task(3), top(1), top(4)],
      linked: [1],
    });
    expect(rows).toEqual([
      { kind: "separator", label: "Tasks of the PR's work items" },
      { kind: "choice", choice: task(2) },
      { kind: "choice", choice: task(3) },
      { kind: "separator", label: "Your list" },
      { kind: "choice", choice: top(4) },
    ]);
  });

  it("puts a typed number first, even one that is in no list", () => {
    const rows = linkWorkItemRows({ typed: "#67744", near: [], list: [top(1)], linked: [] });
    expect(rows.at(0)).toEqual({ kind: "typed", id: 67744 });
  });

  it("shows what it knows of a typed number and does not repeat it below", () => {
    const rows = linkWorkItemRows({ typed: "2", near: [task(2), task(3)], list: [], linked: [] });
    expect(rows).toEqual([
      { kind: "typed", id: 2, known: task(2) },
      { kind: "separator", label: "Tasks of the PR's work items" },
      { kind: "choice", choice: task(3) },
    ]);
  });

  it("offers no typed row for a work item already linked or for text", () => {
    expect(linkWorkItemRows({ typed: "1", near: [], list: [], linked: [1] })).toEqual([]);
    expect(linkWorkItemRows({ typed: "abc", near: [], list: [], linked: [] })).toEqual([]);
  });
});

describe("branch pickers", () => {
  const listed = (
    id: number,
    level: ListedItem["level"],
    extra: Partial<ListedItem> = {},
  ): ListedItem => ({
    id,
    title: `T${String(id)}`,
    type: "X",
    level,
    branches: [],
    ...extra,
  });
  const items = [
    listed(10, "requirement"),
    listed(11, "task", { parentId: 20 }),
    listed(12, "task", { parentId: 10 }),
    listed(13, "bug", { branches: ["feature/x"] }),
    listed(14, "portfolio"),
    listed(11, "task", { parentId: 20 }),
    listed(15, "bug"),
  ];

  it("lists the tasks, those under the target's work items first, each once", () => {
    expect(taskChoices(items, [10]).map((t) => t.id)).toEqual([12, 11]);
  });

  it("lists the requirement-level items and bugs without the branch", () => {
    expect(backlogChoices(items, "feature/x").map((i) => i.id)).toEqual([10, 15]);
  });
});
