import type { UiState } from "./App.tsx";

// Which cards have their task list open (019 FR-008), kept in the page's saved state as two id
// lists: `tasksOpen` (opened) and `tasksClosed` (closed against an open default). Today every list
// is closed by default, so `tasksClosed` only matters after "Expand all"; spec 023 adds lists that
// open by default because of alerts, and `tasksClosed` is how the person closes those.

/** At most this many ids in each list; the oldest are dropped. */
export const MAX_TASK_LISTS = 200;

type Lists = Pick<UiState, "tasksOpen" | "tasksClosed">;
type Patch = Required<Lists>;

const capped = (ids: readonly number[]): number[] => ids.slice(-MAX_TASK_LISTS);

/** The task list of a work item is open: closed by default, open once asked and not closed since. */
export function isTasksOpen(id: number, ui: Lists): boolean {
  return (ui.tasksOpen ?? []).includes(id) && !(ui.tasksClosed ?? []).includes(id);
}

/** The lists after one card's task list is opened or closed. */
export function toggledTasks(ui: Lists, id: number, open: boolean): Patch {
  const without = (list: readonly number[] | undefined) => (list ?? []).filter((x) => x !== id);
  return open
    ? { tasksOpen: capped([...without(ui.tasksOpen), id]), tasksClosed: without(ui.tasksClosed) }
    : { tasksOpen: without(ui.tasksOpen), tasksClosed: capped([...without(ui.tasksClosed), id]) };
}

/** The lists after Expand all (`expanded`) or Collapse all, for the cards that have tasks. */
export function allTasks(ids: readonly number[], expanded: boolean): Patch {
  return expanded
    ? { tasksOpen: capped(ids), tasksClosed: [] }
    : { tasksOpen: [], tasksClosed: capped(ids) };
}
