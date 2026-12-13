import type { MarkKind, TeamColumn, TreeRow } from "../../../core/structure/model.ts";

// The words of the structure matrix: the accessible name of a mark and the tooltips (049 FR-007).
// Pure, so the matrix and its stories say the same.

export type MatrixMode = "iterations" | "areas";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "14–25 Dec", "28 Dec–8 Jan": the dates of an iteration, from the ISO dates Azure DevOps gives. */
export function formatRange(start?: string, finish?: string): string | undefined {
  const a = start ? new Date(start) : undefined;
  const b = finish ? new Date(finish) : undefined;
  if (!a || !b || Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return undefined;
  const day = (d: Date) => `${d.getUTCDate()}`;
  const mon = (d: Date) => MONTHS[d.getUTCMonth()] ?? "";
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${day(a)}–${day(b)} ${mon(b)}`
    : `${day(a)} ${mon(a)}–${day(b)} ${mon(b)}`;
}

/** The nearest ancestor of `rows[index]` that `team` owns with its sub-areas. */
export function ownerAbove(
  rows: readonly TreeRow[],
  index: number,
  teamId: string,
): TreeRow | undefined {
  let depth = rows[index]?.depth ?? 0;
  for (let i = index - 1; i >= 0 && depth > 0; i--) {
    const r = rows[i];
    if (!r || r.depth >= depth) continue;
    depth = r.depth;
    if (r.marks[teamId]?.includes("ownsWithChildren")) return r;
  }
  return undefined;
}

/** The sentences of a cell, in the order the tooltip lists them. */
export function describeCell(
  kinds: readonly MarkKind[],
  team: string,
  row: TreeRow,
  owner: TreeRow | undefined,
  mode: MatrixMode,
): string[] {
  const has = (k: MarkKind) => kinds.includes(k);
  const n = row.name;
  const through = owner?.name ?? "a parent";
  const backlogLine = `Backlog iteration of ${team}: the root of its backlog. Its sprints are chosen under it, and items here with no sprint wait in its backlog.`;
  const defaultLine =
    mode === "areas"
      ? `Default area of ${team}: work items it creates get this area.`
      : `Default iteration of ${team}: work items it creates get this iteration.`;
  const extras = [
    ...(has("backlog") ? [backlogLine] : []),
    ...(has("default") ? [defaultLine] : []),
  ];
  const dates = formatRange(row.start, row.finish);
  let primary: string | undefined;
  if (has("ownsWithChildren") && has("inherited"))
    primary = `${team} owns ${n} (and through ${through}): counted once`;
  else if (has("ownsWithChildren")) primary = `${team} owns ${n} and its sub-areas`;
  else if (has("ownsOnly")) primary = `${team} owns ${n} (not its sub-areas)`;
  else if (has("inherited")) primary = `${team} owns ${n} through ${through}`;
  else if (has("current")) primary = `${team} follows ${n} (current)`;
  else if (has("selected")) primary = `${team} follows ${n}`;
  if (primary) return [primary, ...(dates && !owner ? [dates] : []), ...extras];
  if (extras.length > 0) return extras;
  return [mode === "areas" ? `${team} doesn't own ${n}` : `${team} doesn't follow ${n}`];
}

/** The path of a row: the names of its ancestors and its own, joined with a backslash. */
export function pathOf(rows: readonly TreeRow[], index: number): string {
  const names: string[] = [];
  let depth = Infinity;
  for (let i = index; i >= 0; i--) {
    const r = rows[i];
    if (r && r.depth < depth) {
      names.unshift(r.name);
      depth = r.depth;
    }
  }
  return names.join("\\");
}

/** What a "Not set up" team lacks, and what that causes. */
export function notSetUpText(team: TeamColumn): string {
  const noArea = !team.defaultArea;
  const noBacklog = !team.backlogIteration;
  if (noArea && noBacklog)
    return "Not set up: no area and no backlog iteration. Its backlog shows no work items until they are chosen.";
  if (noArea)
    return "Not set up: no area. Its backlog shows no work items until an area is chosen.";
  return "Not set up: no backlog iteration. Its backlog has no iteration to show until one is chosen.";
}
