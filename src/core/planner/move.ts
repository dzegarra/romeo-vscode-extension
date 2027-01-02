// Moving a requirement or bug to another sprint (FR-013, FR-016): from one read of the item and its child
// Tasks, the plan of PATCHes: the item's `System.IterationPath`, then that of each Task in the Proposed state
// category. Tasks in another category stay and are listed as side effects. With the date fields set (033/FR-003),
// the Feature and the Epic the item leaves and joins get their derived dates, one PATCH each. States are told apart by category from the process metadata, never by name (constitution I). Pure.
import type { Classified, ProcessModel } from "../process/model";
import { classify } from "../process/stateCategory";
import { samePath } from "../sprints/paths";
import { dayStamp, nearestDay, type Day } from "./dates";
import type { FeatureShift } from "./featureShift";
import type { ParentDrop } from "./parentDrop";
import { dateFieldsOf, type DateFields, type TypeFieldTypes } from "./dateFields";
import type { TeamSprint } from "./release";
import { derivedDates, type DerivedItem, type LeftAlone } from "./derivedDates";
import {
  pathName,
  restoreField,
  setField,
  writeRequest,
  type JsonPatchOp,
  type StepLine,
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
  /**
   * The sprint's days `[from, to)`: the item's new place for the derived dates. `null`: the release
   * iteration, which has no place in them (060/FR-013).
   */
  days?: { from: Day; to: Day } | null;
}

/** A Feature or Epic whose dates the move may change: as read just before it. */
export interface MoveDateParent {
  id: number;
  rev: number;
  type: string;
  title: string;
}

/** What the date lines need (033/FR-003); absent or `setting` empty: no date lines, nothing written. */
export interface MoveDates {
  setting: DateFields;
  typeFields: TypeFieldTypes;
  range: { start: Day; end: Day } | undefined;
  /** Every item of the computation, the moved item and the children read included. */
  items: ReadonlyMap<number, DerivedItem>;
  /** The Feature and the Epic the item leaves and joins, Feature first. */
  parents: readonly MoveDateParent[];
}

export interface MoveInput {
  process: ProcessModel;
  item: MoveItem;
  tasks: readonly MoveTask[];
  target: MoveTarget;
  /** The process's name of the task level (`levels.task.name`, plural); "child items" when it has none. */
  childName?: string;
  dates?: MoveDates;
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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function shortDay(day: Day | undefined): string {
  if (day === undefined) return "–";
  const date = new Date(day * 86_400_000);
  return `${MONTHS[date.getUTCMonth()]} ${String(date.getUTCDate())}`;
}

const LEFT_ALONE: Record<Exclude<LeftAlone, "noField">, string> = {
  childNotRead: "a child could not be read",
  outsideRelease: "a child is planned outside the release",
  nothingPlanned: "nothing is planned in it",
};

type Place = { from: Day; to: Day } | null;

/** A sprint's place in the derived dates; `null` for the release iteration (060/FR-013). */
export const placeOfSprint = (s: TeamSprint): Place =>
  s.wholeRelease ? null : { from: s.start, to: s.end + 1 };

/** The date lines and steps of the Features and Epics: old → new, unchanged, or left alone with the reason. */
export function dateParts(
  dates: MoveDates | undefined,
  placed: ReadonlyMap<number, Place>,
  title: string,
  always = false,
): { lines: MoveLine[]; steps: WriteStep[] } | undefined {
  if (!dates || (placed.size === 0 && !always)) return undefined;
  const ctx = {
    items: dates.items,
    range: dates.range,
    setting: dates.setting,
    typeFields: dates.typeFields,
    placed,
  };
  const lines: MoveLine[] = [];
  const steps: WriteStep[] = [];
  for (const parent of dates.parents) {
    const fields = dateFieldsOf(dates.typeFields, parent.type, dates.setting);
    if (!fields) continue;
    const derived = derivedDates(parent.id, ctx);
    const label = parent.type;
    if ("leftAlone" in derived) {
      if (derived.leftAlone !== "noField") {
        lines.push({
          label,
          text: `${parent.title} · dates left alone: ${LEFT_ALONE[derived.leftAlone]}`,
          tone: "plain",
        });
      }
      continue;
    }
    const stored = dates.items.get(parent.id);
    const ops: JsonPatchOp[] = [];
    const revert: JsonPatchOp[] = [];
    const stepLines: StepLine[] = [];
    const parts: string[] = [];
    const one = (field: string, name: string, value: unknown, day: Day) => {
      if (nearestDay(value) === day) return;
      const stamp = dayStamp(day);
      ops.push(setField(field, stamp));
      revert.push(restoreField(field, value));
      stepLines.push({
        id: parent.id,
        field,
        old: typeof value === "string" ? value : "",
        new: stamp,
      });
      parts.push(`${name} ${shortDay(nearestDay(value))} → ${shortDay(day)}`);
    };
    one(fields.start, "Start date", stored?.start, derived.start);
    one(fields.target, "Target date", stored?.target, derived.target);
    if (stepLines.length === 0) {
      lines.push({
        label,
        text: `${parent.title} · dates unchanged (${shortDay(derived.start)} – ${shortDay(derived.target)})`,
        tone: "plain",
      });
      continue;
    }
    lines.push({ label, text: `${parent.title} · ${parts.join(" · ")}`, tone: "plain" });
    steps.push({
      request: writeRequest(parent.id, parent.rev, ops, title),
      revert,
      line: stepLines[0]!,
      lines: stepLines,
    });
  }
  return { lines, steps };
}

export function planMove(input: MoveInput, forceDialog = false): MovePlan {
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
  const dateWork = dateParts(
    input.dates,
    target.days === undefined ? new Map() : new Map([[item.id, target.days]]),
    `Move #${String(item.id)} to ${name}`,
  );
  if (dateWork) {
    steps.push(...dateWork.steps);
    lines.push(...dateWork.lines);
  }
  const started = classify(process, item.type, item.state) !== "Proposed";
  if (started) {
    lines.push({
      label: "started",
      text: `It is ${item.state}: work may be under way on it.`,
      tone: "warn",
    });
  }
  const needsDialog = tasks.length > 0 || started || (dateWork?.steps.length ?? 0) > 0;
  return {
    title,
    steps,
    ids: steps.map((s) => s.request.id),
    needsDialog,
    ...(needsDialog || forceDialog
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

/** A Feature shift as read just before it: the moving items and Tasks with their revision and sprint. */
export interface ShiftPlanInput {
  shift: FeatureShift;
  /** The items and Tasks of `shift.moves`, as read just before (by id). */
  read: ReadonlyMap<number, MoveItem>;
  featureTitle: string;
  /** The Feature's parent and grandparent's date inputs (033/FR-003); absent: no date lines. */
  dates?: MoveDates;
}

/** The dialog of a Feature shift: one line per moved item or Task, the staying list, the date lines. */
export interface ShiftDialog {
  itemId: number;
  title: string;
  lines: MoveLine[];
  staying: { id: number; why: string }[];
}

export interface ShiftPlan extends WritePlan {
  ids: number[];
  /** Always confirmed first (FR-005): the dialog lists what moves and what stays. */
  dialog?: ShiftDialog;
}

const sprintsText = (by: number): string =>
  `${by > 0 ? "+" : "\u2212"}${String(Math.abs(by))} sprint${Math.abs(by) === 1 ? "" : "s"}`;

/**
 * The PATCHes of a Feature shift (033/FR-005): the iteration path of each moving item and Task, then the dates of the
 * Feature and Epic as they will be after it (FR-003). Pure: `shift` comes from `shiftFeature`.
 */
export function planFeatureShift(input: ShiftPlanInput): ShiftPlan {
  const { shift, read } = input;
  const title = `Moved ${input.featureTitle} ${sprintsText(shift.by)}`;
  if (shift.refused) return { title, steps: [], ids: [], refusal: shift.refused };
  const steps: WriteStep[] = [];
  const lines: MoveLine[] = [];
  const placed = new Map<number, Place>();
  for (const m of shift.moves) {
    const old = read.get(m.id);
    if (!old) {
      return { title, steps: [], ids: [], refusal: `#${String(m.id)} could not be read.` };
    }
    if (samePath(old.iterationPath, m.to.path)) continue;
    const label = m.task ? `child #${String(m.id)}` : `#${String(m.id)}`;
    steps.push({
      request: writeRequest(
        m.id,
        old.rev,
        [setField(ITERATION_FIELD, m.to.path)],
        `Move ${label} to ${m.to.name}`,
      ),
      revert: [restoreField(ITERATION_FIELD, old.iterationPath)],
      line: { id: m.id, field: ITERATION_FIELD, old: old.iterationPath, new: m.to.path },
    });
    lines.push({
      label,
      text: `${pathName(old.iterationPath)} \u2192 ${m.to.name}`,
      tone: "plain",
    });
    if (!m.task) placed.set(m.id, placeOfSprint(m.to));
  }
  if (steps.length === 0) return { title, steps: [], ids: [], refusal: "Nothing to write." };
  if (shift.staying.length > 0) {
    lines.push({
      label: "stay",
      text: shift.staying.map((s) => `#${String(s.id)} (${s.why})`).join(", "),
      tone: "warn",
    });
  }
  const dateWork = dateParts(input.dates, placed, title);
  if (dateWork) {
    steps.push(...dateWork.steps);
    lines.push(...dateWork.lines);
  }
  return {
    title,
    steps,
    ids: steps.map((s) => s.request.id),
    dialog: {
      itemId: shift.featureId,
      title: `${title}?`,
      lines,
      staying: shift.staying,
    },
  };
}

export const HIERARCHY_REVERSE = "System.LinkTypes.Hierarchy-Reverse";

/** The dropped item and its Tasks as read just before the write. */
export interface ParentDropRead {
  item: MoveItem & { title: string; teamValue?: string; relationIndex?: number };
  /** The Tasks that move with it (by id). */
  tasks: ReadonlyMap<number, MoveItem & { teamValue?: string }>;
  /** The team field written (the lane's, usually `System.AreaPath`). */
  teamField: string;
  /** The URL of the new parent as the server gave it. */
  parentUrl: string;
  oldParentTitle?: string;
  newParentTitle: string;
  dates?: MoveDates;
}

/**
 * The PATCHes of a parent drop (033/FR-007): per item, `test /rev`, `remove /relations/{index}` (the index from the
 * fresh read), `add` the Hierarchy-Reverse relation, plus the team field and the iteration for another lane; its
 * Tasks follow; then the dates of the Features and Epics the item leaves and joins (FR-003). Pure.
 */
export function planParentDrop(drop: ParentDrop, read: ParentDropRead): ShiftPlan {
  const { item } = read;
  const title = `Moved #${String(item.id)} under #${String(drop.newParent)}`;
  const none = (refusal: string): ShiftPlan => ({ title, steps: [], ids: [], refusal });
  if (drop.refused) return none(drop.refused);
  if (drop.reparent && drop.oldParent !== undefined && read.item.relationIndex === undefined) {
    return none(`#${String(item.id)}: its current parent link could not be found.`);
  }
  const ops: JsonPatchOp[] = [];
  const revert: JsonPatchOp[] = [];
  const stepLines: StepLine[] = [];
  const lines: MoveLine[] = [];
  if (drop.reparent) {
    if (drop.oldParent !== undefined)
      ops.push({ op: "remove", path: `/relations/${String(read.item.relationIndex)}` });
    ops.push({
      op: "add",
      path: "/relations/-",
      value: { rel: HIERARCHY_REVERSE, url: read.parentUrl },
    });
    stepLines.push({
      id: item.id,
      field: "System.Parent",
      old: drop.oldParent === undefined ? "" : String(drop.oldParent),
      new: String(drop.newParent),
      relation: {
        rel: HIERARCHY_REVERSE,
        ...(drop.oldParent === undefined ? {} : { oldParent: drop.oldParent }),
        newParent: drop.newParent,
      },
    });
    lines.push({
      label: "Parent",
      text:
        (drop.oldParent === undefined
          ? "none"
          : `#${String(drop.oldParent)} ${read.oldParentTitle ?? ""}`.trim()) +
        ` \u2192 #${String(drop.newParent)} ${read.newParentTitle}`,
      tone: "plain",
    });
  }
  if (drop.teamValue) {
    ops.push(setField(read.teamField, drop.teamValue.new));
    revert.push(restoreField(read.teamField, drop.teamValue.old));
    stepLines.push({
      id: item.id,
      field: read.teamField,
      old: drop.teamValue.old,
      new: drop.teamValue.new,
    });
    lines.push({
      label: "Team",
      text: `${drop.teamValue.old || "none"} \u2192 ${drop.teamValue.new}`,
      tone: "plain",
    });
  }
  if (drop.to) {
    ops.push(setField(ITERATION_FIELD, drop.to.path));
    revert.push(restoreField(ITERATION_FIELD, item.iterationPath));
    stepLines.push({
      id: item.id,
      field: ITERATION_FIELD,
      old: item.iterationPath,
      new: drop.to.path,
    });
    lines.push({
      label: "Sprint",
      text: `${pathName(item.iterationPath)} \u2192 ${drop.to.name}`,
      tone: "plain",
    });
  }
  const steps: WriteStep[] = [];
  if (stepLines.length > 0) {
    steps.push({
      request: writeRequest(
        item.id,
        item.rev,
        ops,
        `Move #${String(item.id)} under #${String(drop.newParent)}`,
      ),
      revert,
      line: stepLines[0]!,
      lines: stepLines,
    });
  }
  for (const t of drop.tasks) {
    const old = read.tasks.get(t.id);
    if (!old) return none(`#${String(t.id)} could not be read.`);
    const tops: JsonPatchOp[] = [];
    const trevert: JsonPatchOp[] = [];
    const tlines: StepLine[] = [];
    if (t.teamValue) {
      tops.push(setField(read.teamField, t.teamValue.new));
      trevert.push(restoreField(read.teamField, old.teamValue));
      tlines.push({
        id: t.id,
        field: read.teamField,
        old: old.teamValue ?? "",
        new: t.teamValue.new,
      });
    }
    if (t.to) {
      tops.push(setField(ITERATION_FIELD, t.to.path));
      trevert.push(restoreField(ITERATION_FIELD, old.iterationPath));
      tlines.push({ id: t.id, field: ITERATION_FIELD, old: old.iterationPath, new: t.to.path });
    }
    if (tlines.length === 0) continue;
    steps.push({
      request: writeRequest(t.id, old.rev, tops, `Move child #${String(t.id)}`),
      revert: trevert,
      line: tlines[0]!,
      lines: tlines,
    });
    lines.push({
      label: `child #${String(t.id)}`,
      text: [
        t.teamValue ? `${t.teamValue.old || "none"} \u2192 ${t.teamValue.new}` : "",
        t.to ? `${pathName(old.iterationPath)} \u2192 ${t.to.name}` : "",
      ]
        .filter(Boolean)
        .join(" \u00b7 "),
      tone: "plain",
    });
  }
  const dateWork = dateParts(
    read.dates,
    drop.to ? new Map([[item.id, placeOfSprint(drop.to)]]) : new Map(),
    title,
    true,
  );
  if (dateWork) {
    steps.push(...dateWork.steps);
    lines.push(...dateWork.lines);
  }
  if (steps.length === 0) return none("Nothing to write.");
  return {
    title,
    steps,
    ids: steps.map((s) => s.request.id),
    dialog: { itemId: item.id, title: `${title}?`, lines, staying: [] },
  };
}

/** The lines of one item in a group: each label starts with its id (a first line `#id` already does). */
const prefixed = (id: number, lines: readonly MoveLine[]): MoveLine[] =>
  lines.map((l) =>
    l.label.startsWith(`#${String(id)}`) ? l : { ...l, label: `#${String(id)} \u00b7 ${l.label}` },
  );

export interface SeveralInput {
  /** One per card that moves, each with the sprint of its own team; their `dates` are ignored. */
  moves: readonly MoveInput[];
  /** The picked cards already in their sprint: listed, not written. */
  stays: readonly { id: number; why: string }[];
  /** The Features and Epics the cards leave (one set for the whole group): their dates as they will be after. */
  dates?: MoveDates;
}

/**
 * Several picked cards dropped on one day (033/FR-010): `planMove` of each (its Tasks follow as for one card), the
 * lines grouped per item, then the dates of the Features and Epics once for all (FR-003). Always the dialog. One
 * refusal refuses all (nothing is written). Pure: `checkGroupDrop` found the sprints.
 */
export function planSeveral(input: SeveralInput): ShiftPlan {
  const title = `Moved ${String(input.moves.length)} items`;
  const none = (refusal: string): ShiftPlan => ({ title, steps: [], ids: [], refusal });
  const steps: WriteStep[] = [];
  const lines: MoveLine[] = [];
  const staying = [...input.stays];
  const placed = new Map<number, Place>();
  let first: number | undefined;
  for (const move of input.moves) {
    const { dates: _dates, ...bare } = move;
    // Read fresh: already in the sprint now, so it stays.
    if (samePath(bare.item.iterationPath, bare.target.path)) {
      staying.push({
        id: bare.item.id,
        why: `already in ${bare.target.name ?? pathName(bare.target.path)}`,
      });
      continue;
    }
    const part = planMove(bare, true);
    if (part.refusal) return none(`#${String(bare.item.id)}: ${part.refusal}`);
    first ??= bare.item.id;
    steps.push(...part.steps);
    lines.push(...prefixed(bare.item.id, part.dialog?.lines ?? []));
    if (bare.target.days !== undefined) placed.set(bare.item.id, bare.target.days);
  }
  if (steps.length === 0 || first === undefined)
    return none("They are all in that sprint already.");
  if (staying.length > 0) {
    lines.push({
      label: "stay",
      text: staying.map((s) => `#${String(s.id)} (${s.why})`).join(", "),
      tone: "plain",
    });
  }
  const dateWork = dateParts(input.dates, placed, title);
  if (dateWork) {
    steps.push(...dateWork.steps);
    lines.push(...dateWork.lines);
  }
  return {
    title,
    steps,
    ids: steps.map((s) => s.request.id),
    dialog: { itemId: first, title: `${title}?`, lines, staying: [...staying] },
  };
}

/**
 * Several cards dropped on a Feature (033/FR-010, FR-007, FR-008): `planParentDrop` of each, the lines grouped per
 * item, then the dates once for all (the items leave their Features and join this one). One refusal refuses all.
 */
export function planParentDropSeveral(
  entries: readonly { drop: ParentDrop; read: ParentDropRead }[],
  dates?: MoveDates,
  staying: readonly { id: number; why: string }[] = [],
): ShiftPlan {
  const target = entries[0]?.drop.newParent;
  const title = `Moved ${String(entries.length)} items under #${String(target)}`;
  const none = (refusal: string): ShiftPlan => ({ title, steps: [], ids: [], refusal });
  if (entries.length === 0 || target === undefined) return none("Nothing to write.");
  const steps: WriteStep[] = [];
  const lines: MoveLine[] = [];
  const placed = new Map<number, Place>();
  for (const { drop, read } of entries) {
    const { dates: _dates, ...bare } = read;
    const part = planParentDrop(drop, bare);
    if (part.refusal) {
      return none(
        part.refusal.startsWith("#") ? part.refusal : `#${String(drop.id)}: ${part.refusal}`,
      );
    }
    steps.push(...part.steps);
    lines.push(...prefixed(drop.id, part.dialog?.lines ?? []));
    if (drop.to) placed.set(drop.id, placeOfSprint(drop.to));
  }
  if (staying.length > 0) {
    lines.push({
      label: "stay",
      text: staying.map((s) => `#${String(s.id)} (${s.why})`).join(", "),
      tone: "plain",
    });
  }
  const dateWork = dateParts(dates, placed, title, true);
  if (dateWork) {
    steps.push(...dateWork.steps);
    lines.push(...dateWork.lines);
  }
  if (steps.length === 0) return none("Nothing to write.");
  return {
    title,
    steps,
    ids: steps.map((s) => s.request.id),
    dialog: { itemId: entries[0]!.drop.id, title: `${title}?`, lines, staying: [...staying] },
  };
}
