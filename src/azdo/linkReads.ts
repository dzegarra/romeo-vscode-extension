import type { WorkItemChoice } from "../core/actions/linkChoices";
import { parseRelations } from "../core/links/parseRelations";
import { readWorkItems, type BatchItem } from "./batch";
import type { Gateway } from "./gateway";
import { personOf } from "./assignReads";

// The read behind Link to a work item… on a pull request (017 FR-009, FR-015, port of
// `tasksNearPullRequest`): the tasks under the PR's work items, and under the parent of the ones
// that are tasks (their siblings). Which type is a task, and which item is removed, is decided by
// the caller from the process, never by a name here.

const text = (item: BatchItem, field: string): string => {
  const v = item.fields[field];
  return typeof v === "string" ? v : "";
};

export interface NearTasksRules {
  /** The type is on the task level of the team's backlog. */
  isTask: (type: string) => boolean;
  /** The item is in the Removed category of its process. */
  isRemoved: (type: string, state: string) => boolean;
  /** `uniqueName` of the signed-in user, shown as "You". */
  me?: string;
}

export async function readTasksNear(
  gateway: Gateway,
  org: string,
  ids: readonly number[],
  rules: NearTasksRules,
): Promise<WorkItemChoice[]> {
  if (ids.length === 0) return [];
  const heads = await readWorkItems(gateway, org, ids, { expand: "relations" });
  const parentIds = heads.flatMap((head) => {
    const parent = parseRelations(head.relations).parent;
    return rules.isTask(text(head, "System.WorkItemType")) && parent !== undefined ? [parent] : [];
  });
  const parents = parentIds.length
    ? await readWorkItems(gateway, org, [...new Set(parentIds)], { expand: "relations" })
    : [];
  const childIds = [
    ...new Set([...heads, ...parents].flatMap((i) => parseRelations(i.relations).children)),
  ];
  const children = childIds.length
    ? await readWorkItems(gateway, org, childIds, { expand: "relations" })
    : [];
  return children
    .filter((c) => {
      const type = text(c, "System.WorkItemType");
      return rules.isTask(type) && !rules.isRemoved(type, text(c, "System.State"));
    })
    .map((c): WorkItemChoice => {
      const person = personOf(c.fields["System.AssignedTo"]);
      const assignee = person
        ? rules.me !== undefined && person.uniqueName?.toLowerCase() === rules.me.toLowerCase()
          ? "You"
          : person.name
        : undefined;
      return {
        id: c.id,
        title: text(c, "System.Title"),
        type: text(c, "System.WorkItemType"),
        state: text(c, "System.State"),
        ...(assignee ? { assignee } : {}),
      };
    });
}
