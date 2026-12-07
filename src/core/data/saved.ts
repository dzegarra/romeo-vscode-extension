import { mergeAnswer } from "./merge";
import type { LinkRow, QueryRow, WorkItemRow } from "./types";

// The saved copy of one organization and project (036/FR-014, FR-015): pure checks and merges.
// No vscode, no azdo; the store in `src/store/data/savedCopy.ts` reads and writes the disk.

/** Bumped when the shape of the copy changes: an older copy is a miss. */
export const SAVED_FORMAT = 1;
export const SAVED_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface SavedCopy {
  format: number;
  savedAt: number;
  org: string;
  project: string;
  items: WorkItemRow[];
  links: LinkRow[];
  queries: QueryRow[];
  asOf?: string;
  linksAsOf?: string;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The copy has this format, is under 7 days old and is of this organization and project. */
export function isUsable(
  copy: unknown,
  want: { org: string; project: string; now: number },
): copy is SavedCopy {
  if (typeof copy !== "object" || copy === null) return false;
  const c = copy as Partial<SavedCopy>;
  return (
    c.format === SAVED_FORMAT &&
    typeof c.savedAt === "number" &&
    want.now - c.savedAt < SAVED_MAX_AGE_MS &&
    typeof c.org === "string" &&
    typeof c.project === "string" &&
    same(c.org, want.org) &&
    same(c.project, want.project) &&
    Array.isArray(c.items) &&
    Array.isArray(c.links) &&
    Array.isArray(c.queries)
  );
}

/**
 * What to keep: the SYNCED rows (the caller never passes an optimistic overlay) of the project,
 * the links of those items and the queries of the project. Rows are copied field by field, so
 * nothing else (a token, a pending write) can ride along.
 */
export function toSave(o: {
  org: string;
  project: string;
  now: number;
  items: Iterable<WorkItemRow>;
  links: Iterable<LinkRow>;
  queries: Iterable<QueryRow>;
  asOf?: string;
  linksAsOf?: string;
}): SavedCopy {
  const items: WorkItemRow[] = [];
  for (const r of o.items) {
    if (!same(r.project, o.project)) continue;
    const row: WorkItemRow = {
      key: r.key,
      id: r.id,
      project: r.project,
      rev: r.rev,
      fields: r.fields,
      fieldsRead: r.fieldsRead,
    };
    if (r.relations) row.relations = r.relations;
    if (r.relationsAt !== undefined) row.relationsAt = r.relationsAt;
    items.push(row);
  }
  const ids = new Set(items.map((r) => r.id));
  const copy: SavedCopy = {
    format: SAVED_FORMAT,
    savedAt: o.now,
    org: o.org,
    project: o.project,
    items,
    links: [...o.links]
      .filter((l) => ids.has(l.source))
      .map((l) => ({ key: l.key, source: l.source, target: l.target, type: l.type })),
    queries: [...o.queries]
      .filter((q) => same(q.project, o.project))
      .map((q) => ({ key: q.key, project: q.project, ids: q.ids, asOf: q.asOf })),
  };
  if (o.asOf) copy.asOf = o.asOf;
  if (o.linksAsOf) copy.linksAsOf = o.linksAsOf;
  return copy;
}

function mergeRow(disk: WorkItemRow | undefined, mine: WorkItemRow): WorkItemRow {
  if (!disk) return mine;
  const sameRev = disk.rev === mine.rev;
  const diskRelationsNewer = sameRev && (disk.relationsAt ?? 0) > (mine.relationsAt ?? 0);
  const { row } = mergeAnswer(
    disk,
    {
      id: mine.id,
      rev: mine.rev,
      fields: mine.fields,
      ...(mine.relations && !diskRelationsNewer ? { relations: mine.relations } : {}),
      readAt: mine.relationsAt ?? 0,
      fieldsAsked: Object.keys(mine.fieldsRead),
    },
    { key: mine.key, project: mine.project },
  );
  if (row.rev === mine.rev) {
    // mergeAnswer stamps one time on all fields; keep each field's own read time.
    const fieldsRead: Record<string, number> = {};
    for (const f of Object.keys(row.fieldsRead)) {
      fieldsRead[f] = Math.max(mine.fieldsRead[f] ?? 0, sameRev ? (disk.fieldsRead[f] ?? 0) : 0);
    }
    row.fieldsRead = fieldsRead;
    if (row.relations === mine.relations && mine.relationsAt !== undefined)
      row.relationsAt = mine.relationsAt;
  }
  return row;
}

const newer = (a?: string, b?: string) => (a && b ? (a >= b ? a : b) : (a ?? b));

/**
 * My copy over the one on disk (another window's): items row by row by the rev rule, so another
 * window's items stay; links and queries joined by key (the newer `asOf` wins); newer watermarks.
 */
export function mergeCopies(disk: SavedCopy | undefined, mine: SavedCopy): SavedCopy {
  if (!disk) return mine;
  const items = new Map(disk.items.map((r) => [r.key, r]));
  for (const r of mine.items) items.set(r.key, mergeRow(items.get(r.key), r));
  const links = new Map(disk.links.map((l) => [l.key, l]));
  for (const l of mine.links) links.set(l.key, l);
  const queries = new Map(disk.queries.map((q) => [q.key, q]));
  for (const q of mine.queries) {
    const held = queries.get(q.key);
    if (!held || q.asOf >= held.asOf) queries.set(q.key, q);
  }
  const out: SavedCopy = {
    ...mine,
    items: [...items.values()],
    links: [...links.values()],
    queries: [...queries.values()],
  };
  const asOf = newer(disk.asOf, mine.asOf);
  const linksAsOf = newer(disk.linksAsOf, mine.linksAsOf);
  if (asOf) out.asOf = asOf;
  if (linksAsOf) out.linksAsOf = linksAsOf;
  return out;
}
