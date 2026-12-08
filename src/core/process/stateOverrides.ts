// The walk shared by the user's per-state settings (`states.colors`, `states.categories`):
//   { "<org>/<project>" | "*": { "<type>" | "*": { "<state>": value } } }
// Names ignore case and surrounding spaces. Anything invalid, at any level, is ignored.
// Precedence, per state: project+type, project+*, *+type, *+*. Pure: no vscode import.

const ANY = "*";
const SEP = "\u0000";

/** A parsed setting: a lookup by `project, type, state` (all lower case). */
export type StateMap<T> = ReadonlyMap<string, T>;

const key = (project: string, type: string, state: string): string =>
  [project, type, state].join(SEP);

const norm = (s: string): string => s.trim().toLowerCase();

const own = (v: unknown): Record<string, unknown> | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined;

/** Walks the setting; `validate` returns the stored value, or undefined to skip the entry. */
export function parseStateMap<T>(
  raw: unknown,
  validate: (v: unknown) => T | undefined,
): Map<string, T> {
  const out = new Map<string, T>();
  const projects = own(raw);
  if (!projects) return out;
  for (const [project, types] of Object.entries(projects)) {
    const byType = own(types);
    if (!byType) continue;
    for (const [type, states] of Object.entries(byType)) {
      const byState = own(states);
      if (!byState) continue;
      for (const [state, value] of Object.entries(byState)) {
        const valid = validate(value);
        if (valid !== undefined) out.set(key(norm(project), norm(type), norm(state)), valid);
      }
    }
  }
  return out;
}

/** The most specific entry for a state (FR-002), or undefined. */
export function lookupState<T>(
  map: StateMap<T>,
  org: string,
  project: string,
  type: string,
  state: string,
): T | undefined {
  const proj = norm(`${org}/${project}`);
  const t = norm(type);
  const s = norm(state);
  return (
    map.get(key(proj, t, s)) ??
    map.get(key(proj, ANY, s)) ??
    map.get(key(ANY, t, s)) ??
    map.get(key(ANY, ANY, s))
  );
}
