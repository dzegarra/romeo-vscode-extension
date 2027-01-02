// The writes of the Parent suggestions that no drag makes (043/FR-006; FR-007, option 1): several items take their
// parent's team field value, or go to their parent's iteration outside the release, with their Tasks, planned from
// fresh reads. Tasks are chosen by state category. Pure; no process, type or state name (I).
import type { ProcessModel } from "../process/model";
import { classify, isOpen } from "../process/stateCategory";
import { samePath } from "../sprints/paths";
import { teamOfItem, type OwnerTeam } from "./items";
import { dateParts, ITERATION_FIELD, type MoveDates, type MoveLine, type ShiftPlan } from "./move";
import { pathName, restoreField, setField, writeRequest, type WriteStep } from "./writes";

/** An item as read just before the write. */
export interface ParentFixItem {
  id: number;
  rev: number;
  type: string;
  state: string;
  iterationPath: string;
  /** Its team field value (API-TEAM-6). */
  teamValue?: string;
  parentId?: number;
}

export interface ParentFixRead {
  process: ProcessModel;
  parent: ParentFixItem & { title: string };
  /** The items of the edit, as they are now; one no longer under the parent is left alone. */
  children: readonly ParentFixItem[];
  /** Their Tasks (`parentId`: the item they belong to). */
  tasks: readonly ParentFixItem[];
  /** The process's name of the task level (plural); "child items" when it has none. */
  childName?: string;
}

const ref = (id: number): string => `#${String(id)}`;
const refs = (items: readonly { id: number }[]): string => items.map((i) => ref(i.id)).join(", ");

const same = (a: string | undefined, b: string | undefined): boolean =>
  (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

const step = (
  item: ParentFixItem,
  field: string,
  old: string | undefined,
  value: string,
  describe: string,
): WriteStep => ({
  request: writeRequest(item.id, item.rev, [setField(field, value)], describe),
  revert: [restoreField(field, old)],
  line: { id: item.id, field, old: old ?? "", new: value },
});

const followers = (read: ParentFixRead, following: readonly ParentFixItem[]): MoveLine[] =>
  following.length === 0
    ? []
    : [
        {
          label: `${String(following.length)} ${read.childName?.trim() || "child items"}`,
          text: `${refs(following)} follow`,
          tone: "plain",
        },
      ];

function planOf(
  parentId: number,
  title: string,
  steps: WriteStep[],
  lines: MoveLine[],
  staying: { id: number; why: string }[],
  refusal: string,
): ShiftPlan {
  if (steps.length === 0) return { title, steps, ids: [], refusal };
  return {
    title,
    steps,
    ids: steps.map((s) => s.request.id),
    dialog: { itemId: parentId, title: `${title}?`, lines, staying },
  };
}

/**
 * FR-006: the children whose team field value no planner team owns take the parent's, started ones included; it
 * moves nothing in time. Their Tasks not Completed or Removed with the same old value follow.
 */
export function planTeamValueFix(read: ParentFixRead & { teams: readonly OwnerTeam[] }): ShiftPlan {
  const { process, parent, teams } = read;
  const field = teams[0]?.field ?? "System.AreaPath";
  const word = field === "System.AreaPath" ? "area" : "team value";
  const value = parent.teamValue ?? "";
  const owned = (v: string): boolean => !!teamOfItem(teams, { [field]: v });
  const children = read.children.filter(
    (c) =>
      c.parentId === parent.id &&
      isOpen(classify(process, c.type, c.state)) &&
      !!c.teamValue &&
      !same(c.teamValue, value) &&
      !owned(c.teamValue),
  );
  const title = `Set the ${word} of ${refs(children)} to ${pathName(value)}`;
  const nothing = `Nothing to write: refresh the plan.`;
  if (!owned(value)) return { title, steps: [], ids: [], refusal: nothing };
  const steps: WriteStep[] = [];
  const lines: MoveLine[] = [];
  for (const child of children) {
    steps.push(step(child, field, child.teamValue, value, `Set the ${word} of ${ref(child.id)}`));
    lines.push({
      label: ref(child.id),
      text: `${child.teamValue ?? ""} → ${value}`,
      tone: "plain",
    });
    const following = read.tasks.filter(
      (t) =>
        t.parentId === child.id &&
        isOpen(classify(process, t.type, t.state)) &&
        same(t.teamValue, child.teamValue),
    );
    for (const task of following) {
      steps.push(step(task, field, task.teamValue, value, `Set the ${word} of ${ref(task.id)}`));
    }
    lines.push(...followers(read, following));
  }
  return planOf(parent.id, title, steps, lines, [], nothing);
}

export interface IterationFixRead extends ParentFixRead {
  /** "Is in the release shown" (`inReleaseShown`): a parent that is back in it moves nothing. */
  inRelease: (iterationPath: string) => boolean;
  /** `readMoveDates` of one of the children (033/FR-003); absent: no date lines. */
  dates?: MoveDates;
}

/**
 * FR-007, option 1: the unstarted children and their Proposed Tasks go to the parent's own iteration. The others stay
 * and are listed in amber. Then the dates of the Feature and the Epic.
 */
export function planIterationFix(read: IterationFixRead): ShiftPlan {
  const { process, parent, dates } = read;
  const target = parent.iterationPath;
  const name = pathName(target);
  const steps: WriteStep[] = [];
  const lines: MoveLine[] = [];
  const staying: { id: number; why: string }[] = [];
  const moved: ParentFixItem[] = [];
  const nothing = "None of them can move: they are started or already there. Refresh the plan.";
  if (!target || read.inRelease(target))
    return { title: `Move to ${name}`, steps, ids: [], refusal: nothing };
  const move = (item: ParentFixItem): WriteStep =>
    step(item, ITERATION_FIELD, item.iterationPath, target, `Move ${ref(item.id)} to ${name}`);
  for (const child of read.children) {
    if (child.parentId !== parent.id || samePath(child.iterationPath, target)) continue;
    const category = classify(process, child.type, child.state);
    if (category !== "Proposed") {
      if (category === "Completed" || category === "Removed") continue;
      staying.push({ id: child.id, why: child.state });
      lines.push({
        label: ref(child.id),
        text: `It is ${child.state}: work may be under way on it, so it stays in ${pathName(child.iterationPath)}.`,
        tone: "warn",
      });
      continue;
    }
    moved.push(child);
    steps.push(move(child));
    lines.push({
      label: ref(child.id),
      text: `${pathName(child.iterationPath)} → ${name}`,
      tone: "plain",
    });
    const following = read.tasks.filter(
      (t) =>
        t.parentId === child.id &&
        classify(process, t.type, t.state) === "Proposed" &&
        !samePath(t.iterationPath, target),
    );
    steps.push(...following.map(move));
    lines.push(...followers(read, following));
  }
  const title = `Moved ${refs(moved)} to ${name}`;
  // Outside the release, as the reads for the dates place a sprint elsewhere: the Feature is then left alone.
  const away = dates?.range ? { from: dates.range.start - 2, to: dates.range.start - 1 } : null;
  const dateWork = moved.length
    ? dateParts(dates, new Map(moved.map((c) => [c.id, away])), title)
    : undefined;
  if (dateWork) {
    steps.push(...dateWork.steps);
    lines.push(...dateWork.lines);
  }
  return planOf(parent.id, title, steps, lines, staying, nothing);
}
