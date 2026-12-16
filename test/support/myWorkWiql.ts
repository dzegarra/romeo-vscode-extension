import { str } from "../../src/core/myWork/fields";
import type { WorkItem } from "../../src/core/myWork/model";
import { pathIsUnder, samePath } from "../../src/core/sprints/paths";

// The fakes' reading of 004's query (myWorkQuery): each sprint, limited to its areas when it has
// any. Only the shapes myWorkQuery writes; anything else matches nothing.

const unquote = (s: string): string => s.replace(/''/g, "'");

interface Scope {
  path: string;
  areas: { value: string; includeChildren: boolean }[];
}

export function scopesIn(wiql: string): Scope[] {
  return [
    ...wiql.matchAll(
      /\[System\.IterationPath\] = '((?:[^']|'')*)'(?: AND \(((?:[^()']|'(?:[^']|'')*')*)\))?/g,
    ),
  ].map((m) => ({
    path: unquote(m[1]!),
    areas: [...(m[2] ?? "").matchAll(/\[System\.AreaPath\] (UNDER|=) '((?:[^']|'')*)'/g)].map(
      (a) => ({ value: unquote(a[2]!), includeChildren: a[1] === "UNDER" }),
    ),
  }));
}

/** Whether `w` is in one of the query's sprints, inside that sprint's areas (assignee not checked). */
export function inScopes(scopes: readonly Scope[], w: WorkItem): boolean {
  const iteration = str(w, "System.IterationPath");
  const area = str(w, "System.AreaPath");
  return scopes.some(
    (s) =>
      samePath(s.path, iteration) &&
      (s.areas.length === 0 || s.areas.some((a) => pathIsUnder(area, a.value, a.includeChildren))),
  );
}
