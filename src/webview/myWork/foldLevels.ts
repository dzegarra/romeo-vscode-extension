import type { GroupModel } from "../protocol.ts";
import { taskTotal } from "../components/WorkItemCard/tasksTip.ts";
import type { UiState } from "./App.tsx";
import { allTasks, isTasksOpen } from "./taskLists.ts";

// The Collapse / Expand buttons of the Work toolbar (031 FR-011, FR-012): one level per press,
// judged on the visible cards, applied to every listed card or sprint. Pure logic.

export type Level = "tasks" | "cards" | "sprints";
export type Dir = "collapse" | "expand";

export interface FoldInput {
  groups: readonly GroupModel[];
  folds: UiState["folds"];
  compact: readonly number[];
  tasksOpen?: number[];
  tasksClosed?: number[];
  /** No sprint cards (`romeo-azdo.cards.ungrouped`): no sprint level, the group is always open. */
  ungrouped?: boolean;
}

const EMPTY_TASKS = { todo: 0, doing: 0, done: 0, prs: 0 };
const hasTasks = (c: GroupModel["cards"][number]): boolean =>
  taskTotal(c.card?.tasks ?? EMPTY_TASKS) > 0;

const sprintOpen = (g: GroupModel, folds: FoldInput["folds"], ungrouped?: boolean): boolean =>
  ungrouped === true || folds[`group:${g.key}`] !== true;
const closedOpen = (g: GroupModel, folds: FoldInput["folds"]): boolean =>
  folds[`closed:${g.key}`] === false;

/** Cards the person can see: those of open sprints, plus the closed ones when their row is open. */
function visibleCards(i: FoldInput): GroupModel["cards"] {
  return i.groups.flatMap((g) =>
    sprintOpen(g, i.folds, i.ungrouped)
      ? [...g.cards, ...(closedOpen(g, i.folds) ? g.closed : [])]
      : [],
  );
}

const listedCards = (groups: readonly GroupModel[]): GroupModel["cards"] =>
  groups.flatMap((g) => [...g.cards, ...g.closed]);

export function nextCollapse(i: FoldInput): Level | null {
  const normal = visibleCards(i).filter((c) => !i.compact.includes(c.id));
  if (normal.some((c) => hasTasks(c) && isTasksOpen(c.id, i))) return "tasks";
  if (normal.length > 0) return "cards";
  return !i.ungrouped && i.groups.some((g) => sprintOpen(g, i.folds)) ? "sprints" : null;
}

export function nextExpand(i: FoldInput): Level | null {
  if (i.groups.some((g) => !sprintOpen(g, i.folds, i.ungrouped))) return "sprints";
  const visible = visibleCards(i);
  if (visible.some((c) => i.compact.includes(c.id))) return "cards";
  const closedTasks = visible.some(
    (c) => !i.compact.includes(c.id) && hasTasks(c) && !isTasksOpen(c.id, i),
  );
  return closedTasks ? "tasks" : null;
}

const LABELS: Record<Dir, Record<Level | "none", string>> = {
  collapse: {
    tasks: "Collapse all tasks",
    cards: "Collapse all cards",
    sprints: "Collapse all sprints",
    none: "Collapse all",
  },
  expand: {
    sprints: "Expand all sprints",
    cards: "Expand all cards",
    tasks: "Expand all tasks",
    none: "Expand all",
  },
};

/** The button's label and tooltip; no level: the disabled label. */
export const levelLabel = (dir: Dir, level: Level | null): string => LABELS[dir][level ?? "none"];

/** The UiState patch of one press, over every listed card or sprint (never the `closed:` rows). */
export function applyLevel(level: Level, dir: Dir, i: FoldInput): Partial<UiState> {
  const expanded = dir === "expand";
  if (level === "tasks")
    return allTasks(
      listedCards(i.groups)
        .filter(hasTasks)
        .map((c) => c.id),
      expanded,
    );
  if (level === "cards") return { compact: expanded ? [] : listedCards(i.groups).map((c) => c.id) };
  const folds = { ...i.folds };
  for (const g of i.groups) folds[`group:${g.key}`] = !expanded;
  return { folds };
}
