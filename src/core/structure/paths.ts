// One path key for the nodes of the project trees (049). Azure DevOps writes the same node in
// several formats (API-TEAM-8, API-TEAM-22): this key is built from the names only, so they meet.

const SEP = "\\";

/** The key of a node: its names from the project root, joined and compared without case (as `sameName`). */
export const pathKey = (names: readonly string[]): string =>
  names.map((n) => n.normalize("NFC").toLocaleLowerCase()).join(SEP);

/**
 * The key of a path as the API writes it:
 * - a classification node path starts with a backslash and has the structure segment second
 *   (`\P\Iteration\R1\S1`, `\P\Area\X`): that segment is dropped;
 * - a team value, a sprint path or `System.IterationPath` has neither (`P\R1\S1`, `P\X`).
 * The project root is just the project name in both.
 */
export function pathKeyOf(path: string): string {
  const isNode = path.startsWith(SEP);
  const parts = path.split(SEP).filter((p) => p !== "");
  if (isNode && parts.length >= 2) parts.splice(1, 1);
  return pathKey(parts);
}

export interface NodeRef {
  /** The node's `identifier` GUID. */
  identifier?: string;
  key: string;
}

/** A lookup for a team's sprint (API-TEAM-7): by node `identifier` (the sprint's `id`) first, then by path key. */
export function nodeFinder<T extends NodeRef>(
  nodes: readonly T[],
): (id: string | undefined, path: string | undefined) => T | undefined {
  const byId = new Map<string, T>();
  const byKey = new Map<string, T>();
  for (const n of nodes) {
    if (n.identifier) byId.set(n.identifier.toLowerCase(), n);
    if (!byKey.has(n.key)) byKey.set(n.key, n);
  }
  return (id, path) => {
    const hit = id ? byId.get(id.toLowerCase()) : undefined;
    if (hit) return hit;
    return path ? byKey.get(pathKeyOf(path)) : undefined;
  };
}
