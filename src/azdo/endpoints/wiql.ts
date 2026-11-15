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
