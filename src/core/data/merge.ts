import type { Relation } from "../links/model";
import type { WorkItemRow } from "./types";

// The rev rule (036/FR-002): lower rev is ignored; the same rev merges (a link-only write
// keeps rev, API-WI-26); a higher rev replaces the fields and forgets the reads not in it.

export interface Answer {
  id: number;
  rev: number;
  fields: Record<string, unknown>;
  relations?: Relation[];
  readAt: number;
  /** Field refs the read asked for (a field the item lacks is absent from `fields`). */
  fieldsAsked: readonly string[];
}

export interface MergeResult {
  row: WorkItemRow;
  changed: boolean;
}

export function mergeAnswer(
  held: WorkItemRow | undefined,
  a: Answer,
  base: { key: string; project: string },
): MergeResult {
  const reads = (refs: readonly string[]) => Object.fromEntries(refs.map((f) => [f, a.readAt]));
  if (!held) {
    const row: WorkItemRow = {
      key: base.key,
      id: a.id,
      project: base.project,
      rev: a.rev,
      fields: { ...a.fields },
      fieldsRead: reads(a.fieldsAsked),
    };
    if (a.relations) {
      row.relations = a.relations;
      row.relationsAt = a.readAt;
    }
    return { row, changed: true };
  }
  if (a.rev < held.rev) return { row: held, changed: false };
  const row: WorkItemRow = { ...held, rev: a.rev };
  if (a.rev === held.rev) {
    row.fields = { ...held.fields, ...a.fields };
    row.fieldsRead = { ...held.fieldsRead, ...reads(a.fieldsAsked) };
  } else {
    row.fields = { ...a.fields };
    const kept: Record<string, number> = {};
    for (const [f, at] of Object.entries(held.fieldsRead)) if (f in a.fields) kept[f] = at;
    row.fieldsRead = { ...kept, ...reads(a.fieldsAsked) };
    // The held relations may be stale too: a want for relations reads them again.
    delete row.relations;
    delete row.relationsAt;
  }
  if (a.relations) {
    row.relations = a.relations;
    row.relationsAt = a.readAt;
  }
  return { row, changed: JSON.stringify(row) !== JSON.stringify(held) };
}
