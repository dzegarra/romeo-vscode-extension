// Classification paths (API-TEAM-8): classification nodes use `\Project\Iteration\Release 1\S1`,
// team iterations and work item fields use `Project\Release 1\S1`. Compared without case.

/** `\Project\Iteration\Release 1\S1` → `Project\Release 1\S1` (also for `\Project\Area\…`). */
export function nodePathToItemPath(nodePath: string): string {
  const parts = nodePath.replace(/^\\+/, "").split("\\");
  if (parts.length >= 2 && /^(iteration|area)$/i.test(parts[1] ?? "")) parts.splice(1, 1);
  return parts.join("\\");
}

/** `Project\Release 1\S1` → `\Project\Iteration\Release 1\S1`. */
export function itemPathToNodePath(itemPath: string, structure: "Iteration" | "Area"): string {
  const [project, ...rest] = itemPath.replace(/^\\+/, "").split("\\");
  return ["", project, structure, ...rest].join("\\");
}

export const samePath = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** Whether `path` is `root`, or below it when `includeChildren` (on `\` boundaries, 004/FR-009). */
export function pathIsUnder(path: string, root: string, includeChildren: boolean): boolean {
  const p = path.toLowerCase();
  const r = root.toLowerCase().replace(/\\+$/, "");
  return p === r || (includeChildren && p.startsWith(r + "\\"));
}
