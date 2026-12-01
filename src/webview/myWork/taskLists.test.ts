import { describe, expect, it } from "vitest";
import { MAX_TASK_LISTS, allTasks, isTasksOpen, toggledTasks } from "./taskLists.ts";

describe("task lists (019 FR-008)", () => {
  it("are closed by default", () => {
    expect(isTasksOpen(1, {})).toBe(false);
  });

  it("opens and closes one card", () => {
    const opened = toggledTasks({}, 1, true);
    expect(isTasksOpen(1, opened)).toBe(true);
    const closed = toggledTasks(opened, 1, false);
    expect(isTasksOpen(1, closed)).toBe(false);
    expect(closed.tasksOpen).toEqual([]);
    expect(closed.tasksClosed).toEqual([1]);
    expect(isTasksOpen(1, toggledTasks(closed, 1, true))).toBe(true);
  });

  it("a card in both lists is closed", () => {
    expect(isTasksOpen(1, { tasksOpen: [1], tasksClosed: [1] })).toBe(false);
  });

  it("Expand all opens every card; closing one leaves the others open", () => {
    const all = allTasks([1, 2, 3], true);
    expect([1, 2, 3].map((id) => isTasksOpen(id, all))).toEqual([true, true, true]);
    const after = toggledTasks(all, 2, false);
    expect([1, 2, 3].map((id) => isTasksOpen(id, after))).toEqual([true, false, true]);
  });

  it("Collapse all closes every card", () => {
    const all = allTasks([1, 2], false);
    expect([1, 2].map((id) => isTasksOpen(id, all))).toEqual([false, false]);
    expect(isTasksOpen(1, toggledTasks(all, 1, true))).toBe(true);
  });

  it("keeps the last 200 of each list", () => {
    const ids = Array.from({ length: MAX_TASK_LISTS + 5 }, (_, i) => i + 1);
    expect(allTasks(ids, true).tasksOpen).toEqual(ids.slice(5));
    expect(allTasks(ids, false).tasksClosed).toEqual(ids.slice(5));
    const full = { tasksOpen: ids.slice(0, MAX_TASK_LISTS) };
    const next = toggledTasks(full, 999, true);
    expect(next.tasksOpen).toHaveLength(MAX_TASK_LISTS);
    expect(next.tasksOpen.at(-1)).toBe(999);
    expect(next.tasksOpen[0]).toBe(2);
  });
});
