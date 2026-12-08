import {
  STATE_CATEGORIES,
  type ProcessModel,
  type StateCategory,
  type StateInfo,
  type WorkItemTypeInfo,
} from "./model";
import { lookupState, parseStateMap, type StateMap } from "./stateOverrides";

// The `romeo-azdo.states.categories` setting (039): the category the user wants for a state, by project and type.
//   { "<org>/<project>" | "*": { "<type>" | "*": { "<state>": "<category>" } } }
// Names and categories ignore case. Anything invalid, at any level, is ignored. Pure: no vscode import.
// Precedence, per state: project+type, project+*, *+type, *+* (see stateOverrides.ts), then the process's own category.

/** The parsed setting: a lookup by `project, type, state` (all lower case). */
export type StateCategoryOverrides = StateMap<StateCategory>;

const canonical = new Map(STATE_CATEGORIES.map((c) => [c.toLowerCase(), c]));

export const parseStateCategories = (raw: unknown): StateCategoryOverrides =>
  parseStateMap(raw, (v) =>
    typeof v === "string" ? canonical.get(v.trim().toLowerCase()) : undefined,
  );

/**
 * A new model with the categories of this project; the same model when none applies. Never mutates.
 * A state without a color of its own takes the color of the first state of its type in the new
 * category (as Azure DevOps has it), other than itself (FR-005); `states.colors` applies after this.
 */
export function applyStateCategories(
  model: ProcessModel,
  overrides: StateCategoryOverrides,
  org: string,
  project: string,
): ProcessModel {
  if (overrides.size === 0) return model;
  let changed = false;
  const types = model.types.map((t): WorkItemTypeInfo => {
    let typeChanged = false;
    const states = t.states.map((s): StateInfo => {
      const category = lookupState(overrides, org, project, t.name, s.name);
      if (category === undefined || category === s.category) return s;
      typeChanged = true;
      const donor = t.states.find((o) => o !== s && o.category === category);
      return {
        ...s,
        category,
        color: donor?.color ?? s.color,
        categoryOverridden: true,
      };
    });
    if (!typeChanged) return t;
    changed = true;
    return { ...t, states };
  });
  return changed ? { ...model, types } : model;
}
