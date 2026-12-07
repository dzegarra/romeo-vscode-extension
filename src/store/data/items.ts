import type { BatchItem } from "../../azdo/batch";
import type { Answer } from "../../core/data/merge";
import type { WorkItemRow } from "../../core/data/types";
import type { WorkItem } from "../../core/myWork/model";

// The one place a row and the `WorkItem` the builders in `src/core` take are converted (036).

const PROJECT = "System.TeamProject";

/** A row as a WorkItem. `relations` is present only when the row holds them (read expanded). */
export const rowToItem = (row: WorkItemRow): WorkItem => ({
  id: row.id,
  rev: row.rev,
  fields: row.fields,
  ...(row.relations ? { relations: row.relations } : {}),
});

/** A WorkItem as an answer for `applyAnswers`: what a write or another window's record brings. */
export function itemAnswer(
  item: WorkItem | BatchItem,
  readAt: number,
  relations = item.relations,
  rev = item.rev ?? 0,
): { answer: Answer; project: string } {
  const project = item.fields[PROJECT];
  return {
    answer: {
      id: item.id,
      rev,
      fields: item.fields,
      ...(relations ? { relations } : {}),
      readAt,
      fieldsAsked: Object.keys(item.fields),
    },
    project: typeof project === "string" ? project : "",
  };
}
