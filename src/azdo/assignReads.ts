import type { AssignPerson, LinkEdge, WorkFacts, WorkHead } from "../core/actions/assignChoices";
import { keyOfUnknown } from "../core/avatars/descriptor";
import { readWorkItems, type BatchItem } from "./batch";
import type { Gateway } from "./gateway";

// The reads behind Assign to… (017 FR-007, FR-015): the heads of the ancestors, and the work under one
// ancestor with its assignees, from one tree query. Nothing is cached here: who has the work changes.

const HEAD_FIELDS = [
  "System.Title",
  "System.WorkItemType",
  "System.Parent",
  "System.AssignedTo",
] as const;
const FACT_FIELDS = ["System.AssignedTo", "System.State", "System.WorkItemType"] as const;

/** Rows a tree query may answer: a full answer may have lost some, so it is an error, not a count. */
export const TREE_TOP = 20_000;

/** A person from an identity: the display name, the sign-in name and the key of the photo. */
export function personOf(value: unknown): AssignPerson | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { displayName, uniqueName } = value as { displayName?: unknown; uniqueName?: unknown };
  const name = typeof displayName === "string" && displayName !== "" ? displayName : undefined;
  const sign = typeof uniqueName === "string" && uniqueName !== "" ? uniqueName : undefined;
  if (!name && !sign) return undefined;
  const photoKey = keyOfUnknown(value);
  return {
    name: name ?? sign ?? "",
    ...(sign ? { uniqueName: sign } : {}),
    ...(photoKey ? { photoKey } : {}),
  };
}

/** A head from a work item read with the head fields (or a fresh read). */
export function headOf(item: BatchItem): WorkHead {
  const text = (field: string): string => {
    const v = item.fields[field];
    return typeof v === "string" ? v : "";
  };
  const parent = item.fields["System.Parent"];
  const assignee = personOf(item.fields["System.AssignedTo"]);
  return {
    id: item.id,
    title: text("System.Title"),
    type: text("System.WorkItemType"),
    ...(typeof parent === "number" ? { parentId: parent } : {}),
    ...(assignee ? { assignee } : {}),
  };
}

export async function readHeads(
  gateway: Gateway,
  org: string,
  ids: readonly number[],
): Promise<WorkHead[]> {
  if (ids.length === 0) return [];
  return (await readWorkItems(gateway, org, ids, { fields: HEAD_FIELDS })).map(headOf);
}

/** All the children below a work item: `MODE (Recursive)` over the hierarchy links. */
export const descendantsQuery = (root: number): string =>
  `SELECT [System.Id] FROM WorkItemLinks WHERE [Source].[System.Id] = ${String(root)} ` +
  `AND [System.Links.LinkType] = 'System.LinkTypes.Hierarchy-Forward' MODE (Recursive)`;

interface TreeRow {
  source: { id: number } | null;
  target: { id: number };
}

/**
 * The parent-to-child rows under `root` (one query) and the assignee and state of each item found.
 * `removed` decides, from the item's type and state, whether it is in the Removed category.
 */
export async function readDescendants(
  gateway: Gateway,
  org: string,
  project: string,
  root: number,
  removed: (type: string, state: string) => boolean,
): Promise<{ edges: LinkEdge[]; facts: Map<number, WorkFacts> }> {
  const answer = await gateway.json<{ workItemRelations?: TreeRow[] }>({
    org,
    method: "POST",
    read: true,
    path: `/${encodeURIComponent(project)}/_apis/wit/wiql`,
    query: { $top: TREE_TOP },
    apiVersion: "7.1",
    body: { query: descendantsQuery(root) },
  });
  const rows = answer.workItemRelations ?? [];
  if (rows.length >= TREE_TOP) {
    throw new Error(`The work under #${String(root)} is more than one query can answer.`);
  }
  const edges = rows.map((row): LinkEdge => ({
    source: row.source?.id ?? null,
    target: row.target.id,
  }));
  const ids = [...new Set(edges.map((e) => e.target))].filter((id) => id !== root);
  const items = ids.length ? await readWorkItems(gateway, org, ids, { fields: FACT_FIELDS }) : [];
  const facts = new Map<number, WorkFacts>();
  for (const item of items) {
    const assignee = personOf(item.fields["System.AssignedTo"]);
    const type = item.fields["System.WorkItemType"];
    const state = item.fields["System.State"];
    facts.set(item.id, {
      ...(assignee ? { assignee } : {}),
      removed: typeof type === "string" && typeof state === "string" ? removed(type, state) : false,
    });
  }
  return { edges, facts };
}
