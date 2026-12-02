import type { Gateway } from "../gateway";
import type { AnalyticsDiagnostics } from "../requestLog";
import { AzdoError } from "../errors";
import type { StateCategory } from "../../core/answers";
import type { AreaValue, SprintCounts } from "../../core/sprints/model";

// Analytics OData (019 FR-011, API-ANA-1): the count of a sprint's work items per state category,
// in one request. Same PAT as REST; the data is about 30 s behind.

const CATEGORIES: readonly StateCategory[] = [
  "Proposed",
  "InProgress",
  "Resolved",
  "Completed",
  "Removed",
];

/** Analytics answered 401 or 403: the user has no access to it (not a failure to retry). */
export class AnalyticsRefused extends Error {
  override readonly name = "AnalyticsRefused";
}

const quote = (s: string): string => `'${s.replace(/'/g, "''")}'`;

function areaFilter(areas: readonly AreaValue[]): string {
  const parts = areas.map((a) => {
    const root = a.value.replace(/\\+$/, "");
    return a.includeChildren
      ? `(Area/AreaPath eq ${quote(root)} or startswith(Area/AreaPath,${quote(root + "\\")}))`
      : `Area/AreaPath eq ${quote(root)}`;
  });
  return parts.length ? ` and (${parts.join(" or ")})` : "";
}

/** `and WorkItemType ne '…'` per excluded type: the bar counts the cards, never task-level items. */
function typeFilter(excluded: readonly string[]): string {
  return excluded.map((t) => ` and WorkItemType ne ${quote(t)}`).join("");
}

interface Row {
  StateCategory?: string;
  Count?: number;
}

export async function sprintCounts(
  gateway: Gateway,
  org: string,
  project: string,
  sprintPath: string,
  areas: readonly AreaValue[],
  excludedTypes: readonly string[] = [],
  diagnose?: (d: AnalyticsDiagnostics) => void,
): Promise<SprintCounts> {
  const apply = `filter(Iteration/IterationPath eq ${quote(sprintPath)} and StateCategory ne 'Removed'${typeFilter(excludedTypes)}${areaFilter(areas)})/groupby((StateCategory),aggregate($count as Count))`;
  let answer: { value?: Row[] };
  try {
    answer = await gateway.json<{ value?: Row[] }>({
      org,
      method: "GET",
      baseUrl: `https://analytics.dev.azure.com/${encodeURIComponent(org)}`,
      path: `/${encodeURIComponent(project)}/_odata/v4.0-preview/WorkItems`,
      query: {
        $apply: apply,
      },
      apiVersion: "7.1",
      jsonOnly: true,
    });
  } catch (e) {
    if (e instanceof AzdoError && (e.status === 401 || e.status === 403))
      throw new AnalyticsRefused(e.message);
    if (e instanceof AzdoError && (e.kind === "signInRequired" || e.kind === "identityNotAccepted"))
      throw new AnalyticsRefused(e.message);
    throw e;
  }
  // `{ value: [] }` is a real answer (total 0); no list at all is not an answer.
  if (!Array.isArray(answer?.value)) throw new Error("Analytics answered without a list of rows.");
  const byCategory: SprintCounts["byCategory"] = {};
  let total = 0;
  for (const r of answer.value) {
    const c = CATEGORIES.find((x) => x === r.StateCategory);
    if (!c || c === "Removed" || typeof r.Count !== "number") continue;
    byCategory[c] = (byCategory[c] ?? 0) + r.Count;
    total += r.Count;
  }
  if (diagnose) {
    try {
      diagnose({
        filter: apply,
        rows: answer.value.map((r) => ({ StateCategory: r?.StateCategory, Count: r?.Count })),
        total,
      });
    } catch {
      // A diagnostic never fails the count.
    }
  }
  return { byCategory, total };
}
