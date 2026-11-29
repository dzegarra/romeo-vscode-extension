import type { ProcessModel, StateInfo, WorkItemTypeInfo } from "./model";

// The `romeo-azdo.states.colors` setting (014 T053): the user's colors for states, by project and type.
//   { "<org>/<project>" | "*": { "<type>" | "*": { "<state>": "#rrggbb" } } }
// Names ignore case. Anything invalid, at any level, is ignored. Pure: no vscode import.
// Precedence, per state: project+type, project+*, *+type, *+*, then the process's own color.

const ANY = "*";
const SEP = "\u0000";
const COLOR = /^#[0-9a-f]{6}$/i;

/** The parsed setting: a lookup by `project, type, state` (all lower case). */
export type StateColors = ReadonlyMap<string, string>;

const key = (project: string, type: string, state: string): string =>
  [project, type, state].join(SEP);

const own = (v: unknown): Record<string, unknown> | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined;

export function parseStateColors(raw: unknown): StateColors {
  const out = new Map<string, string>();
  const projects = own(raw);
  if (!projects) return out;
  for (const [project, types] of Object.entries(projects)) {
    const byType = own(types);
    if (!byType) continue;
    for (const [type, states] of Object.entries(byType)) {
      const byState = own(states);
      if (!byState) continue;
      for (const [state, color] of Object.entries(byState)) {
        if (typeof color !== "string" || !COLOR.test(color)) continue;
        out.set(
          key(project.trim().toLowerCase(), type.trim().toLowerCase(), state.trim().toLowerCase()),
          color.toLowerCase(),
        );
      }
    }
  }
  return out;
}

/** A new model with the overrides of this project; the same model when none applies. Never mutates. */
export function applyStateColors(
  model: ProcessModel,
  colors: StateColors,
  org: string,
  project: string,
): ProcessModel {
  if (colors.size === 0) return model;
  const proj = `${org}/${project}`.toLowerCase();
  let changed = false;
  const types = model.types.map((t): WorkItemTypeInfo => {
    const type = t.name.toLowerCase();
    let typeChanged = false;
    const states = t.states.map((s): StateInfo => {
      const state = s.name.toLowerCase();
      const color =
        colors.get(key(proj, type, state)) ??
        colors.get(key(proj, ANY, state)) ??
        colors.get(key(ANY, type, state)) ??
        colors.get(key(ANY, ANY, state));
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
