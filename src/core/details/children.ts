import type { ChildRowModel, ChildrenModel, TypeMarker } from "../../webview/detailsProtocol";
import { parseRelations } from "../links/parseRelations";
import { includesName } from "../process/names";
import { typeInfo } from "../process/processModel";
import { stateInfo } from "../process/stateCategory";
import type { DetailsInputs } from "./inputs";
import { stateOptions } from "./stateBar";

// The Children list (012/FR-005, FR-014): rows from the child links in id order. A child that was
// not read is left out silently (constitution II). Tasks mode: the item is at the requirement level
// or is a bug and the team's task level is known; its tasks (children of a task-level type) replace
// the list, each with a state button, and a task can be added. Pure.

type Item = NonNullable<DetailsInputs["item"]>;

const hex = (c: string | undefined) => (c ? (c.startsWith("#") ? c : `#${c}`) : undefined);

function marker(inputs: DetailsInputs, type: string): TypeMarker {
  const ti = inputs.process ? typeInfo(inputs.process, type) : undefined;
  const color = hex(ti?.color);
  return { name: type, ...(color ? { color } : {}), ...(ti?.icon ? { icon: ti.icon } : {}) };
}

export function buildChildren(item: Item, inputs: DetailsInputs): ChildrenModel {
  const levels = inputs.team?.levels ?? [];
  const taskTypes = levels.find((l) => l.kind === "task")?.types ?? [];
  const atRequirement = levels.some(
    (l) => l.kind === "requirement" && includesName(l.types, item.type),
  );
  const isBug = includesName(inputs.process?.bugTypes ?? [], item.type);
  const tasksMode = taskTypes.length > 0 && (atRequirement || isBug);
  const linked = new Map(inputs.linked.map((l) => [l.id, l]));
  const ids = [...new Set(parseRelations(item.relations).children)].sort((a, b) => a - b);
  const rows: ChildRowModel[] = [];
  for (const id of ids) {
    const c = linked.get(id);
    if (!c) continue;
    if (tasksMode && !includesName(taskTypes, c.type)) continue;
    const st = inputs.process ? stateInfo(inputs.process, c.type, c.state) : undefined;
    const ti = inputs.process ? typeInfo(inputs.process, c.type) : undefined;
    const color = hex(st?.color);
    const typeColor = hex(ti?.color);
    const row: ChildRowModel = {
      id,
      type: c.type,
      title: c.title,
      state: c.state,
      ...(color ? { stateColor: color } : {}),
      ...(st ? { category: st.category } : {}),
      ...(typeColor ? { typeColor } : {}),
      ...(ti?.icon ? { typeIcon: ti.icon } : {}),
      ...(c.assignee?.displayName ? { assignee: c.assignee.displayName } : {}),
    };
    if (tasksMode) {
      if (c.rev !== undefined) row.rev = c.rev;
      row.states = stateOptions({ id, type: c.type, state: c.state }, inputs);
      const writing = inputs.taskPending?.[id];
      if (writing !== undefined) {
        row.writing = writing;
        row.state = writing; // the shown state is the pending one while writing
        const w = inputs.process ? stateInfo(inputs.process, c.type, writing) : undefined;
        const wc = hex(w?.color);
        if (wc) row.stateColor = wc;
        else delete row.stateColor;
        if (w) row.category = w.category;
        else delete row.category;
      }
      const refused = inputs.taskRefused?.[id];
      if (refused !== undefined) row.refused = refused;
    }
    rows.push(row);
  }
  if (!tasksMode) return { mode: "children", rows, canAddTask: false, taskTypes: [] };
  const model: ChildrenModel = {
    mode: "tasks",
    rows,
    canAddTask: true,
    taskTypes: taskTypes.length > 1 ? [...taskTypes] : [],
    taskType: marker(inputs, taskTypes[0]!),
  };
  if (inputs.pending?.kind === "addTask") model.adding = inputs.pending.title;
  if (inputs.addRefused) model.addRefused = inputs.addRefused;
  return model;
}
