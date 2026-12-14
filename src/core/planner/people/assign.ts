// Giving a PBI or Bug to a person (035/FR-015): where a drop is allowed, the label while dragging, the lines of the
// dialog and the planned writes. Only in PBI estimates. Pure; the host runs the steps (constitution III).
import type { MoveLine } from "../move";
import { samePath } from "../../sprints/paths";
import {
  pathName,
  restoreField,
  setField,
  writeRequest,
  type StepLine,
  type WritePlan,
  type WriteStep,
} from "../writes";
import { meterAfter, openLoad } from "./candidates";
import type { Meter } from "./load";
import type { CapacityMode } from "./settings";

export const ASSIGNEE_FIELD = "System.AssignedTo";
const ITERATION = "System.IterationPath";

/** What is dropped: a PBI or a Bug of a planner team, with its activity (none: no rule gave one). */
export interface AssignItem {
  team: string;
  activity?: string;
}

/** Where it is dropped: a person's lane or row, or a pool (an activity's unassigned lane; no activity: any, By person). */
export type AssignTarget =
  | { kind: "person"; person: string; team: string; activities: readonly string[] }
  | { kind: "pool"; team: string; activity?: string };

export type DropCheck = { ok: true } | { ok: false; why: string };

/** Who can drop where. `names` shows a person; the reasons are the lane's label. */
export function canAssign(
  mode: CapacityMode | undefined,
  item: AssignItem,
  target: AssignTarget,
  nameOf: (person: string) => string = (p) => p,
): DropCheck {
  if (mode === undefined) return { ok: false, why: "Capacity is off." };
  if (mode !== "pbiEstimates") return { ok: false, why: "Assigning works in PBI estimates only." };
  if (target.team !== item.team) return { ok: false, why: "Another team." };
  if (target.kind === "pool") {
    if (target.activity === undefined) return { ok: true };
    return item.activity === target.activity
      ? { ok: true }
      : { ok: false, why: `Only ${target.activity} items.` };
  }
  if (item.activity !== undefined && !target.activities.includes(item.activity)) {
    return { ok: false, why: `${nameOf(target.person)} has no ${item.activity} capacity.` };
  }
  return { ok: true };
}

/** The label of a dashed lane while dragging: "Give to Bo · Sprint 7", "Unassign · Sprint 7" or why not. */
export function dropLabel(
  check: DropCheck,
  who: string | undefined,
  sprintName: string | undefined,
): string {
  if (!check.ok) return check.why;
  const where = sprintName ? ` · ${sprintName}` : "";
  return `${who === undefined ? "Unassign" : `Give to ${who}`}${where}`;
}

/** One item of the assignment as read just before it. */
export interface AssignRead {
  id: number;
  rev: number;
  /** The sign-in name of the current assignee; none: unassigned. */
  assignee?: string;
  iterationPath: string;
  /** Its state, for the "started" line. */
  state: string;
  /** Past the first state category: work may be under way. */
  started: boolean;
}

export interface AssignInput {
  items: readonly AssignRead[];
  /** The sign-in name of the new assignee; none: left unassigned (a pool). */
  to?: string;
  /** Names for the dialog: the new person's, and the old ones by sign-in name. */
  toName?: string;
  nameOf?: (signIn: string) => string;
  /** The sprint the items move to; none: the sprint is kept. */
  sprint?: { path: string; name?: string };
  /** The new person's meter and the sprint's name per sprint path (capacity line), when they have capacity data. */
  capacity?: readonly { sprint: string; meter: Meter; estimate?: number }[];
}

export interface AssignDialog {
  /** The first item written: the id the move dialog is keyed by. */
  itemId: number;
  /** Items left as they are (already there). */
  staying: { id: number; why: string }[];
  title: string;
  lines: MoveLine[];
  started: boolean;
}

export interface AssignPlan extends WritePlan {
  ids: number[];
  /** Always asked (FR-015). */
  dialog: AssignDialog;
}

/** The new person's capacity in a sprint: "8/10 → 11/10, over" (the unit is the planner's one). */
export function capacityLine(
  who: string,
  sprintName: string,
  meter: Meter,
  estimate: number | undefined,
): MoveLine {
  const after = meterAfter(meter, estimate);
  const cap = meter.capacity === undefined ? "no capacity" : String(meter.capacity);
  const text =
    meter.capacity === undefined
      ? `${who} has no capacity in ${sprintName}`
      : `${String(openLoad(meter))}/${cap} → ${String(openLoad(after))}/${cap}${after.over ? ", over" : ""}`;
  return {
    label: `${who} · ${sprintName}`,
    text,
    tone: after.over || meter.capacity === undefined ? "warn" : "plain",
  };
}

/** The writes and the dialog of giving the items to a person (or to nobody), one PATCH each, with the sprint. */
export function planAssign(input: AssignInput): AssignPlan {
  const { items, to, sprint } = input;
  const nameOf = input.nameOf ?? ((s: string): string => s);
  const toName = input.toName ?? to;
  const target = toName ?? "unassigned";
  const sprintName = sprint ? (sprint.name ?? pathName(sprint.path)) : undefined;
  const title =
    items.length === 1
      ? `Gave #${String(items[0]?.id)} to ${target}`
      : `Gave ${String(items.length)} items to ${target}`;
  const steps: WriteStep[] = [];
  const lines: MoveLine[] = [];
  for (const item of items) {
    const move = sprint !== undefined && !samePath(sprint.path, item.iterationPath);
    const same = (item.assignee ?? "").toLowerCase() === (to ?? "").toLowerCase();
    if (same && !move) continue;
    const ops = [
      ...(same
        ? []
        : [
            to === undefined
              ? ({ op: "remove", path: `/fields/${ASSIGNEE_FIELD}` } as const)
              : ({ op: "replace", path: `/fields/${ASSIGNEE_FIELD}`, value: to } as const),
          ]),
      ...(move ? [setField(ITERATION, sprint.path)] : []),
    ];
    const revert = [
      ...(same ? [] : [restoreField(ASSIGNEE_FIELD, item.assignee)]),
      ...(move ? [restoreField(ITERATION, item.iterationPath)] : []),
    ];
    const stepLines: StepLine[] = [
      ...(same
        ? []
        : [
            {
              id: item.id,
              field: ASSIGNEE_FIELD,
              old: item.assignee ?? "",
              new: to ?? "",
              assign: {
                ...(item.assignee === undefined ? {} : { from: item.assignee }),
                ...(to === undefined ? {} : { to }),
              },
            },
          ]),
      ...(move
        ? [{ id: item.id, field: ITERATION, old: item.iterationPath, new: sprint.path }]
        : []),
    ];
    const first = stepLines[0];
    if (!first) continue;
    steps.push({
      request: writeRequest(item.id, item.rev, ops, `Give #${String(item.id)} to ${target}`),
      revert,
      line: first,
      ...(stepLines.length > 1 ? { lines: stepLines } : {}),
    });
    const from = item.assignee === undefined ? "unassigned" : nameOf(item.assignee);
    const text = [
      same ? undefined : `${from} → ${target}`,
      move ? `${pathName(item.iterationPath)} → ${sprintName ?? pathName(sprint.path)}` : undefined,
    ]
      .filter(Boolean)
      .join(" · ");
    lines.push({ label: `#${String(item.id)}`, text, tone: "plain" });
    if (item.started) {
      lines.push({
        label: "started",
        text: `It is ${item.state}: work may be under way on it.`,
        tone: "warn",
      });
    }
  }
  if (to !== undefined) {
    for (const c of input.capacity ?? []) {
      lines.push(capacityLine(toName ?? to, pathName(c.sprint), c.meter, c.estimate));
    }
  }
  const ids = steps.map((s) => s.request.id);
  return {
    title,
    steps,
    ids,
    ...(ids.length === 0 ? { refusal: "Nothing to change." } : {}),
    dialog: {
      itemId: ids[0] ?? 0,
      staying: items
        .filter((i) => !ids.includes(i.id))
        .map((i) => ({ id: i.id, why: "already there" })),
      title: `${title.replace(/^Gave/, "Give")}?`,
      lines,
      started: items.some((i) => i.started),
    },
  };
}
