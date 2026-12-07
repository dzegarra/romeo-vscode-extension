import type { WorkItemRow } from "./types";

// What to read (036/FR-003): missing items, and held items missing a wanted field or the
// relations, in batches of 200 (API-WI-1). `expand` and `fields` cannot be mixed.

const BATCH = 200;

export type ReadShape = { expand: "relations" } | { fields: string[] };
export interface Read {
  ids: number[];
  shape: ReadShape;
}

export function gaps(
  held: ReadonlyMap<number, WorkItemRow>,
  ids: readonly number[],
  fields: readonly string[],
  relations: boolean,
): Read[] {
  const need: number[] = [];
  const asked = new Set<number>();
  for (const id of ids) {
    if (asked.has(id)) continue;
    asked.add(id);
    const row = held.get(id);
    const missing =
      !row || fields.some((f) => !(f in row.fieldsRead)) || (relations && !row.relations);
    if (missing) need.push(id);
  }
  const shape: ReadShape = relations ? { expand: "relations" } : { fields: [...new Set(fields)] };
  const reads: Read[] = [];
  for (let i = 0; i < need.length; i += BATCH) reads.push({ ids: need.slice(i, i + BATCH), shape });
  return reads;
}
