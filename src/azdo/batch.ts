import type { Gateway } from "./gateway";

// Reads work items of any project with the organization-level batch (006/FR-003):
// at most 200 ids per request (API-WI-1), `errorPolicy: omit` so one unreadable id
// does not fail the rest (API-WI-2), and either `fields` or `$expand` (never both).

export const BATCH_SIZE = 200;

export type BatchShape =
  | { fields: readonly string[] }
  | { expand: "relations" | "fields" | "links" | "all" };

export interface BatchItem {
  id: number;
  rev: number;
  fields: Record<string, unknown>;
  relations?: { rel: string; url: string; attributes?: Record<string, unknown> }[];
  url: string;
}

export async function readWorkItems(
  gateway: Gateway,
  org: string,
  ids: readonly number[],
  shape: BatchShape,
): Promise<BatchItem[]> {
  const unique = [...new Set(ids)];
  const out: BatchItem[] = [];
  for (let i = 0; i < unique.length; i += BATCH_SIZE) {
    const body = {
      ids: unique.slice(i, i + BATCH_SIZE),
      errorPolicy: "omit",
      ...("fields" in shape ? { fields: shape.fields } : { $expand: shape.expand }),
    };
    const answer = await gateway.json<{ value: (BatchItem | null)[] }>({
      org,
      method: "POST",
      read: true,
      path: "/_apis/wit/workitemsbatch",
      apiVersion: "7.1",
      body,
    });
    // With errorPolicy omit an unreadable id is left out (API-WI-2, API-WI-15); null is tolerated too.
    for (const item of answer.value) if (item) out.push(item);
  }
  return out;
}
