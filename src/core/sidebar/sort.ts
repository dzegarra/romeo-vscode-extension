import { SECTION_ORDER } from "../myWork/sectionOrder";
import type { Classified, ProcessModel } from "../process/model";
import { typeInfo } from "../process/processModel";

// The order of the cards inside a sprint (019 FR-001, port of the old `sortWorkItems`): the state
// category of 004/FR-016, then the state's place in its type's process, then the priority field
// named by the `romeo-azdo.cards.priorityField` setting, then the order the list came in (the
// backlog order). Pure: no type, state or field name is written here (constitution I, II).

export interface Sortable {
  type: string;
  state: string;
  category: Classified;
  fields?: Readonly<Record<string, unknown>>;
}

const CATEGORY_ORDER: readonly Classified[] = [...SECTION_ORDER, "Completed", "Removed"];

/** Position of the category: the sections of 004/FR-016, then the closed ones. */
export function categoryRank(category: Classified): number {
  const i = CATEGORY_ORDER.indexOf(category);
  return i === -1 ? CATEGORY_ORDER.length : i;
}

/** Index of the state in its type's process states; a state the process does not list goes last. */
export function stateRank(process: ProcessModel, typeName: string, state: string): number {
  const states = typeInfo(process, typeName)?.states ?? [];
  const i = states.findIndex((s) => s.name.toLowerCase() === state.toLowerCase());
  return i === -1 ? states.length : i;
}

/** 0: a number (ascending), 1: text, 2: no value. */
function priorityKey(value: unknown): [number, number, string] {
  if (typeof value === "number" && Number.isFinite(value)) return [0, value, ""];
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? [0, n, ""] : [1, 0, value.trim().toLowerCase()];
  }
  return [2, 0, ""];
}

export function comparePriority(a: unknown, b: unknown): number {
  const [ka, na, ta] = priorityKey(a);
  const [kb, nb, tb] = priorityKey(b);
  return ka - kb || na - nb || (ta < tb ? -1 : ta > tb ? 1 : 0);
}

/**
 * Sorts a copy of `items`. `priorityField` is the field reference name from the setting; without
 * it, priority plays no part. Equal items keep their input order.
 */
export function sortCards<T extends Sortable>(
  items: readonly T[],
  process: ProcessModel,
  priorityField?: string,
): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        categoryRank(a.item.category) - categoryRank(b.item.category) ||
        stateRank(process, a.item.type, a.item.state) -
          stateRank(process, b.item.type, b.item.state) ||
        (priorityField
          ? comparePriority(a.item.fields?.[priorityField], b.item.fields?.[priorityField])
          : 0) ||
        a.index - b.index,
    )
    .map(({ item }) => item);
}
