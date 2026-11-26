import type { ChildRowModel, ChildrenModel } from "../../webview/detailsProtocol";
import { parseRelations } from "../links/parseRelations";
import { typeInfo } from "../process/processModel";
import { stateInfo } from "../process/stateCategory";
import type { DetailsInputs } from "./inputs";

// The Children list, children mode (012/FR-005): rows from the child links in id order. A child
// that was not read is left out silently (constitution II). Pure.

type Item = NonNullable<DetailsInputs["item"]>;

const hex = (c: string | undefined) => (c ? (c.startsWith("#") ? c : `#${c}`) : undefined);

export function buildChildren(item: Item, inputs: DetailsInputs): ChildrenModel {
  const linked = new Map(inputs.linked.map((l) => [l.id, l]));
  const ids = [...new Set(parseRelations(item.relations).children)].sort((a, b) => a - b);
  const rows: ChildRowModel[] = [];
  for (const id of ids) {
    const c = linked.get(id);
    if (!c) continue;
    const st = inputs.process ? stateInfo(inputs.process, c.type, c.state) : undefined;
    const ti = inputs.process ? typeInfo(inputs.process, c.type) : undefined;
    const color = hex(st?.color);
    const typeColor = hex(ti?.color);
    rows.push({
      id,
      type: c.type,
      title: c.title,
      state: c.state,
      ...(color ? { stateColor: color } : {}),
      ...(st ? { category: st.category } : {}),
      ...(typeColor ? { typeColor } : {}),
      ...(ti?.icon ? { typeIcon: ti.icon } : {}),
      ...(c.assignee?.displayName ? { assignee: c.assignee.displayName } : {}),
    });
  }
  return { mode: "children", rows, canAddTask: false, taskTypes: [] };
}
