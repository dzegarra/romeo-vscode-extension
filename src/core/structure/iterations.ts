// Iteration rows of the project-structure panel (049, FR-003–005, FR-009): the tree × team marks.
import type { IterationNode } from "../answers";
import type { MarkKind, TreeRow } from "./model";
import { nodeFinder, pathKey } from "./paths";
import { orderTeams, type TeamInput } from "./teams";

const UNSET_GUID = "00000000-0000-0000-0000-000000000000";

export interface IterationRows {
  rows: TreeRow[];
  /** Team id → names of the team's sprints that the tree does not have. */
  unknownSprints: Record<string, string[]>;
}

const datePart = (d: string | null | undefined): string | undefined =>
  d ? d.slice(0, 10) : undefined;

interface Flat extends TreeRow {
  identifier: string;
}

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Siblings by start date (undated last), then by name ("Sprint 2" before "Sprint 10"). */
export function compareIterations(a: IterationNode, b: IterationNode): number {
  const sa = datePart(a.attributes?.startDate);
  const sb = datePart(b.attributes?.startDate);
  if (sa !== sb) {
    if (sa === undefined) return 1;
    if (sb === undefined) return -1;
    return sa < sb ? -1 : 1;
  }
  return byName.compare(a.name, b.name);
}

function flatten(node: IterationNode, names: string[], depth: number, out: Flat[]): void {
  const here = [...names, node.name];
  const start = datePart(node.attributes?.startDate);
  const finish = datePart(node.attributes?.finishDate);
  const children = node.children ?? [];
  out.push({
    identifier: node.identifier,
    key: pathKey(here),
    name: node.name,
    depth,
    hasChildren: children.length > 0 || node.hasChildren,
    ...(start ? { start } : {}),
    ...(finish ? { finish } : {}),
    marks: {},
  });
  for (const c of [...children].sort(compareIterations)) flatten(c, here, depth + 1, out);
}

const ORDER: MarkKind[] = ["selected", "current", "backlog", "default"];

/**
 * Rows of the iteration tree, siblings by start date then name (`compareIterations`), with each team's marks (FR-004).
 * `today` is a `YYYY-MM-DD` date: only used for `past` (finish date before it; a node without a finish date is never past).
 * "No team" (FR-009) goes on a dated node no team follows, and nowhere when a team's reads failed (FR-011).
 */
export function iterationRows(
  tree: IterationNode,
  teams: readonly TeamInput[],
  today: string,
): IterationRows {
  const flat: Flat[] = [];
  flatten(tree, [], 0, flat);
  const find = nodeFinder(flat);
  const unknownSprints: Record<string, string[]> = {};
  const followed = new Set<Flat>();

  const mark = (row: Flat | undefined, team: string, kind: MarkKind) => {
    if (!row) return;
    const list = (row.marks[team] ??= []);
    if (!list.includes(kind)) list.push(kind);
  };

  for (const team of orderTeams(teams)) {
    const r = team.reads;
    if (!r.ok) continue;
    for (const sprint of r.iterations) {
      const node = find(sprint.id, sprint.path);
      if (!node) {
        (unknownSprints[team.id] ??= []).push(sprint.name);
        continue;
      }
      followed.add(node);
      mark(node, team.id, "selected");
      if (sprint.attributes.timeFrame === "current") mark(node, team.id, "current");
    }
    const backlog = r.settings.backlogIteration?.id;
    if (backlog && backlog !== UNSET_GUID) mark(find(backlog, undefined), team.id, "backlog");
    // With a macro the default moves with the date: no mark, the header says it (spec US1 #5).
    const def = r.settings.defaultIteration;
    if (def && !r.settings.defaultIterationMacro) mark(find(def.id, undefined), team.id, "default");
  }

  const allRead = teams.every((t) => t.reads.ok);
  const rows: TreeRow[] = flat.map((f) => {
    const { identifier: _id, ...row } = f;
    for (const list of Object.values(row.marks)) {
      list.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    }
    const dated = row.start !== undefined || row.finish !== undefined;
    return {
      ...row,
      ...(row.finish && row.finish < today ? { past: true } : {}),
      ...(allRead && dated && !followed.has(f) ? { hint: { kind: "noTeam" as const } } : {}),
    };
  });
  return { rows, unknownSprints };
}

/**
 * "Show past" off (FR-005): drops past rows, except a row that is some team's current sprint
 * and a row with a shown descendant. The rows are in tree order, so descendants follow their parent.
 */
export function hidePast(rows: readonly TreeRow[]): TreeRow[] {
  const stays = rows.map(
    (r) => !r.past || Object.values(r.marks).some((m) => m.includes("current")),
  );
  return rows.filter((row, i) => {
    if (stays[i]) return true;
    for (let j = i + 1; j < rows.length && rows[j]!.depth > row.depth; j++) {
      if (stays[j]) return true;
    }
    return false;
  });
}
