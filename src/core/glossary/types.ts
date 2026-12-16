import { STATE_CATEGORIES, type ProcessModel } from "../process/model";
import { includesName } from "../process/names";
import type { StateCategory } from "../answers";
import type { GlossaryType } from "./model";

// Types of the glossary (030/FR-006): the process model's types with their states in process
// order. Hidden or disabled types go last.

export function glossaryTypes(process: ProcessModel): GlossaryType[] {
  const rows = process.types.map((t): GlossaryType => {
    return {
      name: t.name,
      ...(t.referenceName ? { referenceName: t.referenceName } : {}),
      ...(t.color ? { color: t.color } : {}),
      ...(t.icon ? { icon: t.icon } : {}),
      hidden: includesName(process.hiddenTypes, t.name),
      disabled: t.disabled,
      ...(t.behavior ? { behavior: t.behavior } : {}),
      states: t.states.map((s) => ({
        name: s.name,
        category: s.category,
        ...(s.color ? { color: s.color } : {}),
        ...(s.categoryOverridden ? { categoryOverridden: true as const } : {}),
      })),
    };
  });
  const last = (t: GlossaryType) => (t.hidden || t.disabled ? 1 : 0);
  return rows
    .map((t, i) => ({ t, i }))
    .sort((a, b) => last(a.t) - last(b.t) || a.i - b.i)
    .map((x) => x.t);
}

/** A type's states grouped by category (053/FR-004): the five categories in order, process order within, empty ones out. */
export function statesByCategory(
  t: GlossaryType,
): { category: StateCategory; states: GlossaryType["states"] }[] {
  return STATE_CATEGORIES.map((category) => ({
    category,
    states: t.states.filter((s) => s.category === category),
  })).filter((g) => g.states.length > 0);
}
