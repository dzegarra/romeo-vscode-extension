import type { ProcessWorkItemType, TypeCategory, TypeState } from "../answers";
import {
  STATE_CATEGORIES,
  type ProcessModel,
  type StateCategory,
  type StateInfo,
  type WorkItemTypeInfo,
} from "./model";
import { sameName } from "./names";

// Builds the ProcessModel of a project (002/FR-004, FR-006, FR-008, FR-009).

const BUG_CATEGORY = "Microsoft.BugCategory";
const HIDDEN_CATEGORY = "Microsoft.HiddenCategory";

const asCategory = (value: string): StateCategory | undefined =>
  STATE_CATEGORIES.find((c) => c.toLowerCase() === value.toLowerCase());

function categoryTypes(categories: readonly TypeCategory[], referenceName: string): string[] {
  return (
    categories.find((c) => c.referenceName === referenceName)?.workItemTypes.map((t) => t.name) ??
    []
  );
}

/**
 * The visible states of a process type, in process order. An inherited type lists a state
 * twice when it is hidden: the system entry and an override with `hidden: true` (API-PROCX-17).
 */
export function visibleStates(type: ProcessWorkItemType): StateInfo[] {
  const states = type.states ?? [];
  const hidden = new Set(states.filter((s) => s.hidden === true).map((s) => s.name.toLowerCase()));
  const seen = new Set<string>();
  const out: { info: StateInfo; order: number }[] = [];
  states.forEach((s, index) => {
    const key = s.name.toLowerCase();
    const category = asCategory(s.stateCategory);
    if (hidden.has(key) || seen.has(key) || !category) return;
    seen.add(key);
    out.push({
      info: { name: s.name, category, ...(s.color ? { color: s.color } : {}) },
      order: s.order ?? index,
    });
  });
  return out.sort((a, b) => a.order - b.order).map((x) => x.info);
}

function behaviorOf(t: ProcessWorkItemType): { behavior?: string } {
  const b = t.behaviors?.find((x) => x.isDefault) ?? t.behaviors?.[0];
  return b ? { behavior: b.behavior.id } : {};
}

export interface ProcessSources {
  templateTypeId?: string;
  categories: readonly TypeCategory[];
  /** The preferred source (API-PROCX-2). */
  processTypes?: readonly ProcessWorkItemType[];
  /** The fallback when the process API is refused: states per type name from the project API. */
  typeStates?: Readonly<Record<string, readonly TypeState[]>>;
}

export function buildProcessModel(src: ProcessSources): ProcessModel {
  let types: WorkItemTypeInfo[];
  if (src.processTypes) {
    types = src.processTypes.map((t) => ({
      name: t.name,
      referenceName: t.referenceName,
      ...(t.color ? { color: t.color } : {}),
      ...(t.icon ? { icon: t.icon } : {}),
      disabled: t.isDisabled === true,
      ...behaviorOf(t),
      states: visibleStates(t),
    }));
  } else {
    types = Object.entries(src.typeStates ?? {}).map(([name, states]) => ({
      name,
      disabled: false,
      states: states.flatMap((s) => {
        const category = asCategory(s.category);
        return category ? [{ name: s.name, category, ...(s.color ? { color: s.color } : {}) }] : [];
      }),
    }));
  }
  return {
    ...(src.templateTypeId ? { templateTypeId: src.templateTypeId } : {}),
    types,
    bugTypes: categoryTypes(src.categories, BUG_CATEGORY),
    hiddenTypes: categoryTypes(src.categories, HIDDEN_CATEGORY),
  };
}

export function typeInfo(
  model: Pick<ProcessModel, "types">,
  typeName: string,
): WorkItemTypeInfo | undefined {
  return model.types.find((t) => sameName(t.name, typeName));
}

/** Type names the fallback must read states for: every type in a category except hidden ones. */
export function fallbackTypeNames(categories: readonly TypeCategory[]): string[] {
  const hidden = new Set(categoryTypes(categories, HIDDEN_CATEGORY).map((n) => n.toLowerCase()));
  const names = new Map<string, string>();
  for (const c of categories)
    for (const t of c.workItemTypes)
      if (!hidden.has(t.name.toLowerCase())) names.set(t.name.toLowerCase(), t.name);
  return [...names.values()];
}

/**
 * The first state of category `InProgress` of a type, in process order (API-PROC-9; 010 research
 * R3, check V1). Past it, someone has moved the item on. Undefined when the type has none.
 */
export function firstInProgressState(
  type: Pick<WorkItemTypeInfo, "states">,
): StateInfo | undefined {
  return type.states.find((s) => s.category === "InProgress");
}
