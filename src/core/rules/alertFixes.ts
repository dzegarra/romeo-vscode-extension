import type { Alert } from "./alerts";

// The quick fixes of the broken team rules of a work item (025 US3, port of the old project's
// rules/alertFixes.ts): what the "Fix a broken team rule…" entry of the right-click menu offers
// (the cards have no buttons, MENU-10). One fix per alert that has one, in the order of the
// alerts: link the branch or the PR of a task to the item, show the other side of a duplicate
// pair (which side to change is the developers' call), change the state of the task an alert
// names (one per open task: the old code offered none, GAP-30), create a task. An alert without a
// fix offers nothing. Pure.

export type AlertFix =
  | { kind: "linkBranch"; branch: string; taskId?: number }
  | { kind: "linkPullRequest"; pullRequestId: number; taskId?: number }
  | { kind: "openItem"; id: number }
  | { kind: "changeState"; id: number }
  | { kind: "createTask" }
  | { kind: "fill"; field: string }
  | { kind: "clear"; field: string };

export interface AlertFixChoice {
  /** "Link branch feature/x to #67145" */
  label: string;
  /** The message of the alert it fixes. */
  detail: string;
  fix: AlertFix;
}

/** `canFill(field)`: a fill entry (029) applies to that field of the item, so an "is empty" alert gets "Fill <field>". */
export function alertFixes(
  id: number,
  alerts: readonly Alert[],
  canFill?: (field: string) => boolean,
): AlertFixChoice[] {
  return alerts.flatMap((alert): AlertFixChoice[] => {
    const f = alert.fix;
    if (alert.rule === "requiredFields" && f?.field !== undefined)
      return canFill?.(f.field)
        ? [
            {
              label: `Fill ${f.label ?? f.field}`,
              detail: alert.message,
              fix: { kind: "fill", field: f.field },
            },
          ]
        : [];
    if (alert.rule === "fillReopened")
      return f?.field !== undefined
        ? [
            {
              label: `Clear ${f.label ?? f.field}`,
              detail: alert.message,
              fix: { kind: "clear", field: f.field },
            },
          ]
        : [];
    if (!f) return [];
    const choice = (label: string, fix: AlertFix): AlertFixChoice => ({
      label,
      detail: alert.message,
      fix,
    });
    if (f.branch !== undefined)
      return [
        choice(`Link branch ${f.branch} to #${id}`, {
          kind: "linkBranch",
          branch: f.branch,
          ...(f.itemId !== undefined ? { taskId: f.itemId } : {}),
        }),
      ];
    if (alert.rule === "taskPullRequestNotLinked" && f.prId !== undefined)
      return [
        choice(`Link PR ${f.prId} to #${id}`, {
          kind: "linkPullRequest",
          pullRequestId: f.prId,
          ...(f.itemId !== undefined ? { taskId: f.itemId } : {}),
        }),
      ];
    // A PR whose task is in the wrong state: change the task's state. No task: no fix.
    if (alert.rule === "pullRequestTask")
      return f.itemId !== undefined
        ? [choice(`Change the state of #${f.itemId}`, { kind: "changeState", id: f.itemId })]
        : [];
    if ((alert.rule === "duplicates" || alert.rule === "notInSprintPlan") && f.itemId !== undefined)
      return [choice(`Show #${f.itemId}`, { kind: "openItem", id: f.itemId })];
    if (f.taskIds)
      return f.taskIds.map((taskId) =>
        choice(`Change the state of #${taskId}`, { kind: "changeState", id: taskId }),
      );
    if (f.createTask) return [choice(`Create a task under #${id}`, { kind: "createTask" })];
    return [];
  });
}

/** What a link fix writes, for the question that comes first (constitution III); undefined: the flow asks by itself. */
export function fixWrites(id: number, fix: AlertFix): string | undefined {
  if (fix.kind === "linkBranch")
    return `This adds a Branch link to ${fix.branch} on work item #${id} in Azure DevOps.`;
  if (fix.kind === "linkPullRequest")
    return `This adds a Pull Request link to PR ${fix.pullRequestId} on work item #${id} in Azure DevOps.`;
  return undefined;
}
