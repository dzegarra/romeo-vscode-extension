import type { ProcessModel, StateInfo, WorkItemTypeInfo } from "./model";
import { lookupState, parseStateMap, type StateMap } from "./stateOverrides";

// The `romeo-azdo.states.colors` setting (014 T053): the user's colors for states, by project and type.
//   { "<org>/<project>" | "*": { "<type>" | "*": { "<state>": "#rrggbb" } } }
// Names ignore case. Anything invalid, at any level, is ignored. Pure: no vscode import.
// Precedence, per state: project+type, project+*, *+type, *+*, then the process's own color.

const COLOR = /^#[0-9a-f]{6}$/i;

/** The parsed setting: a lookup by `project, type, state` (all lower case). */
export type StateColors = StateMap<string>;

export const parseStateColors = (raw: unknown): StateColors =>
  parseStateMap(raw, (v) => (typeof v === "string" && COLOR.test(v) ? v.toLowerCase() : undefined));

/** A new model with the overrides of this project; the same model when none applies. Never mutates. */
export function applyStateColors(
  model: ProcessModel,
  colors: StateColors,
  org: string,
  project: string,
): ProcessModel {
  if (colors.size === 0) return model;
  let changed = false;
  const types = model.types.map((t): WorkItemTypeInfo => {
    let typeChanged = false;
    const states = t.states.map((s): StateInfo => {
      const color = lookupState(colors, org, project, t.name, s.name);
      if (color === undefined) return s;
      typeChanged = true;
      return { ...s, color, overridden: true };
    });
    if (!typeChanged) return t;
    changed = true;
    return { ...t, states };
  });
  return changed ? { ...model, types } : model;
}
