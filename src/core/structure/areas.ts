// Area rows of the project-structure panel (049, FR-006, FR-009): the tree × team marks.
import type { MarkKind, TreeRow } from "./model";
import { pathKey, pathKeyOf } from "./paths";
import { orderTeams, type TeamInput } from "./teams";

export const AREA_FIELD = "System.AreaPath";

/** What the rows need of a node of the area tree (API-TEAM-22); the iteration tree's node fits too. */
export interface AreaTreeNode {
  name: string;
  hasChildren: boolean;
  children?: readonly AreaTreeNode[];
}

export interface AreaRows {
  rows: TreeRow[];
  /** Every readable team has `System.AreaPath` as its team field; when false the rows carry no marks or hints. */
  teamFieldIsArea: boolean;
}

interface Flat extends TreeRow {
  /** Keys of the ancestors, root first. */
  ancestors: string[];
}

function flatten(node: AreaTreeNode, names: string[], ancestors: string[], out: Flat[]): void {
  const here = [...names, node.name];
  const key = pathKey(here);
  const children = node.children ?? [];
  out.push({
    key,
    name: node.name,
    depth: names.length,
    hasChildren: children.length > 0 || node.hasChildren,
    marks: {},
    ancestors,
  });
  for (const c of children) flatten(c, here, [...ancestors, key], out);
}

const ORDER: MarkKind[] = ["ownsWithChildren", "ownsOnly", "inherited", "default"];

/**
 * Rows of the area tree in the server's order, with each team's marks (FR-006).
 * Owned = the team lists the area, or lists an ancestor with sub-areas. "No team" and "Shared by N teams"
 * (FR-009) count owners by that rule, a team once; they go nowhere when a team's reads failed (FR-011)
 * or a team's field is not the area path.
 */
export function areaRows(tree: AreaTreeNode, teams: readonly TeamInput[]): AreaRows {
  const flat: Flat[] = [];
  flatten(tree, [], [], flat);
  const readable = teams.filter((t) => t.reads.ok);
  const teamFieldIsArea = readable.every(
    (t) => t.reads.ok && t.reads.fieldValues.field.referenceName === AREA_FIELD,
  );
  const stripped = (): TreeRow[] => flat.map(({ ancestors: _a, ...row }) => row);
  if (!teamFieldIsArea) return { rows: stripped(), teamFieldIsArea };

  const owners = new Map<string, number>();
  for (const team of orderTeams(teams)) {
    const r = team.reads;
    if (!r.ok) continue;
    // key → includeChildren (a value listed twice counts as with children if either does)
    const listed = new Map<string, boolean>();
    for (const v of r.fieldValues.values) {
      const k = pathKeyOf(v.value);
      listed.set(k, (listed.get(k) ?? false) || v.includeChildren);
    }
    const def = r.fieldValues.defaultValue ? pathKeyOf(r.fieldValues.defaultValue) : undefined;
    for (const row of flat) {
      const marks: MarkKind[] = [];
      const own = listed.get(row.key);
      if (own !== undefined) marks.push(own ? "ownsWithChildren" : "ownsOnly");
      const inherited = own === undefined && row.ancestors.some((a) => listed.get(a) === true);
      if (inherited) marks.push("inherited");
      if (own !== undefined || inherited) owners.set(row.key, (owners.get(row.key) ?? 0) + 1);
      if (def === row.key) marks.push("default");
      if (marks.length)
        row.marks[team.id] = marks.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    }
  }

  const allRead = readable.length === teams.length;
  const rows: TreeRow[] = flat.map(({ ancestors: _a, ...row }) => {
    const n = owners.get(row.key) ?? 0;
    if (!allRead) return row;
    if (n === 0) return { ...row, hint: { kind: "noTeam" as const } };
    if (n >= 2) return { ...row, hint: { kind: "shared" as const, teams: n } };
    return row;
  });
  return { rows, teamFieldIsArea };
}
