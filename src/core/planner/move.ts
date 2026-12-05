// Moving a requirement or bug to another sprint (FR-013, FR-016): from one read of the item and its child
// Tasks, the plan of PATCHes: the item's `System.IterationPath`, then that of each Task in the Proposed state
// category. Tasks in another category stay and are listed as side effects. Feature and Epic dates are not
// written. States are told apart by category from the process metadata, never by name (constitution I). Pure.
import type { Classified, ProcessModel } from "../process/model";
import { classify } from "../process/stateCategory";
import { samePath } from "../sprints/paths";
import {
  pathName,
  restoreField,
  setField,
  writeRequest,
  type WritePlan,
  type WriteStep,
} from "./writes";

export const ITERATION_FIELD = "System.IterationPath";

/** The item as read just before the move. */
export interface MoveItem {
  id: number;
  rev: number;
  type: string;
  state: string;
  iterationPath: string;
}

/** A child Task, read in the same pass. */
export interface MoveTask extends MoveItem {
  title: string;
}

export interface MoveTarget {
  /** The sprint's iteration path. */
  path: string;
  name?: string;
}

export interface MoveInput {
  process: ProcessModel;
  item: MoveItem;
  tasks: readonly MoveTask[];
  target: MoveTarget;
  /** The process's name of the task level (`levels.task.name`, plural); "child items" when it has none. */
  childName?: string;
}

export interface MoveLine {
  label: string;
  text: string;
  tone: "plain" | "warn";
}

/** A Task that is not moved, and why the dialog lists it. */
export interface StayingTask {
  id: number;
  state: string;
  category: Classified;
}

export interface MoveDialog {
  itemId: number;
  title: string;
  lines: MoveLine[];
  /** The item itself is past the Proposed category: work may be under way. */
  started: boolean;
  staying: StayingTask[];
}

export interface MovePlan extends WritePlan {
  /** Ids written, in order: the item, then its moving Tasks. */
  ids: number[];
  /** A confirmation dialog is needed: Tasks are involved or the item is started. */
  needsDialog: boolean;
  dialog?: MoveDialog;
}

const ids = (list: readonly { id: number }[]): string =>
  list.map((t) => `#${String(t.id)}`).join(", ");

export function planMove(input: MoveInput): MovePlan {
  const { process, item, tasks, target } = input;
  const many = input.childName?.trim() || "child items";
  const one = input.childName?.trim() ? many.replace(/s$/i, "") : "child item";
  const name = target.name ?? pathName(target.path);
  const title = `Moved #${String(item.id)} to ${name}`;
  if (samePath(item.iterationPath, target.path)) {
    return { title, steps: [], ids: [], needsDialog: false, refusal: `It is already in ${name}.` };
  }
  const step = (id: number, rev: number, old: string, describe: string): WriteStep => ({
    request: writeRequest(id, rev, [setField(ITERATION_FIELD, target.path)], describe),
    revert: [restoreField(ITERATION_FIELD, old)],
    line: { id, field: ITERATION_FIELD, old, new: target.path },
  });

  const steps: WriteStep[] = [
    step(item.id, item.rev, item.iterationPath, `Move #${String(item.id)} to ${name}`),
  ];
  const moving: MoveTask[] = [];
  const staying: StayingTask[] = [];
  for (const task of tasks) {
    const category = classify(process, task.type, task.state);
    if (category !== "Proposed") {
      staying.push({ id: task.id, state: task.state, category });
    } else if (!samePath(task.iterationPath, target.path)) {
      moving.push(task);
    }
  }
  for (const task of moving) {
    steps.push(
      step(task.id, task.rev, task.iterationPath, `Move ${one} #${String(task.id)} to ${name}`),
    );
  }

  const lines: MoveLine[] = [
    {
      label: `#${String(item.id)}`,
      text: `${pathName(item.iterationPath)} → ${name}`,
      tone: "plain",
    },
  ];
  if (tasks.length > 0) {
    const text = [
      moving.length ? `${ids(moving)} move${moving.length === 1 ? "s" : ""} with it` : "",
      staying.length
        ? `${staying.map((t) => `#${String(t.id)} (${t.state})`).join(", ")} stay${
            staying.length === 1 ? "s" : ""
          } in ${pathName(item.iterationPath)}`
        : "",
    ]
      .filter(Boolean)
      .join(" · ");
    lines.push({
      label: tasks.length === 1 ? `1 ${one}` : `${String(tasks.length)} ${many}`,
      text: text || "already there",
      tone: staying.length ? "warn" : "plain",
    });
  }
  const started = classify(process, item.type, item.state) !== "Proposed";
  if (started) {
    lines.push({
      label: "started",
      text: `It is ${item.state}: work may be under way on it.`,
      tone: "warn",
    });
  }
  const needsDialog = tasks.length > 0 || started;
  return {
    title,
    steps,
    ids: steps.map((s) => s.request.id),
    needsDialog,
    ...(needsDialog
      ? {
          dialog: {
            itemId: item.id,
            title: `Move #${String(item.id)} to ${name}?`,
            lines,
            started,
            staying,
          },
        }
      : {}),
  };
}
