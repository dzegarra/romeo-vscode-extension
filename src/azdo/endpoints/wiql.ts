import type { Gateway } from "../gateway";

// WIQL (004 T001): ids and the server time of the answer, the watermark of 006 (API-WIQL-6).

export interface WiqlAnswer {
  ids: number[];
  asOf: string;
}

export async function queryIds(
  gateway: Gateway,
  org: string,
  project: string,
  wiql: string,
  options: { timePrecision?: boolean; top?: number } = {},
): Promise<WiqlAnswer> {
  const a = await gateway.json<{ asOf: string; workItems: { id: number }[] }>({
    org,
    method: "POST",
    read: true,
    path: `/${encodeURIComponent(project)}/_apis/wit/wiql`,
    query: { timePrecision: options.timePrecision ? true : undefined, $top: options.top },
    apiVersion: "7.1",
    body: { query: wiql },
  });
  return { ids: a.workItems.map((w) => w.id), asOf: a.asOf };
}

/** What the planner reads of the links between work items: dependencies, Related and duplicates. */
export const PLANNER_LINK_TYPES = [
  "System.LinkTypes.Dependency-Forward",
  "System.LinkTypes.Dependency-Reverse",
  "System.LinkTypes.Related",
  "System.LinkTypes.Duplicate-Forward",
  "System.LinkTypes.Duplicate-Reverse",
] as const;

/** Ids per link query: a few rows each, far from the rows one query can answer (old planner). */
export const LINK_IDS_PER_QUERY = 1000;
/** The most rows a link query answers: a full answer may have lost links, so it fails instead. */
export const LINKS_TOP = 20_000;

export function linksQuery(ids: readonly number[], types: readonly string[]): string {
  return (
    `SELECT [System.Id] FROM WorkItemLinks WHERE [Source].[System.Id] IN (${ids.join(", ")}) ` +
    `AND [System.Links.LinkType] IN (${types.map((t) => `'${t}'`).join(", ")}) MODE (MustContain)`
  );
}

/**
 * The links of each work item, as `$expand=relations` gives them (API-WIQL-8), read with a link query
 * (`FROM WorkItemLinks`). A link added from the other item raises no revision (API-WI-5), so links are
 * read fresh, never kept by `rev`. An item with no link is not in the map.
 */
export async function queryLinks(
  gateway: Gateway,
  org: string,
  project: string,
  ids: readonly number[],
  types: readonly string[] = PLANNER_LINK_TYPES,
): Promise<Map<number, { rel: string; url: string }[]>> {
  const out = new Map<number, { rel: string; url: string }[]>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += LINK_IDS_PER_QUERY) {
    const chunk = unique.slice(i, i + LINK_IDS_PER_QUERY);
    const a = await gateway.json<{
      workItemRelations?: {
        rel: string | null;
        source: { id: number } | null;
        target: { url: string };
      }[];
    }>({
      org,
      method: "POST",
      read: true,
      path: `/${encodeURIComponent(project)}/_apis/wit/wiql`,
      query: { $top: LINKS_TOP },
      apiVersion: "7.1",
      body: { query: linksQuery(chunk, types) },
    });
    const rows = a.workItemRelations ?? [];
    // Better an error than a plan with arrows missing.
    if (rows.length >= LINKS_TOP)
      throw new Error(
        `The links of ${String(chunk.length)} work items are more than one query can answer.`,
      );
    for (const { rel, source, target } of rows)
      if (rel !== null && source !== null)
        out.set(source.id, [...(out.get(source.id) ?? []), { rel, url: target.url }]);
  }
  return out;
}
