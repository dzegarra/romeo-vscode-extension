import { describe, expect, it } from "vitest";
import type { WorkItemCard } from "../myWork/model";
import { alertsOfCard, type AlertContext } from "./alertInput";
import type { AlertOwner } from "./settings";

// 025/FR-018: `rules.alertOwner` decides who gets the alerts of an item listed for my tasks in it.

const RULES = {
  tasksOpenWhenFinished: false,
  taskBranchNotLinked: true,
  taskPullRequestNotLinked: false,
  pullRequestTask: { enabled: false, titlePattern: undefined },
  noTasksWhenStarted: false,
  duplicates: false,
  notInSprintPlan: false,
  requiredFields: [],
  tagGroups: [{ name: "size", tags: ["small", "large"] }],
};
const row = (id: number, mine: boolean, branch: string) => ({
  id,
  title: `task ${id}`,
  type: "Task",
  state: "Active",
  category: "InProgress",
  mine,
  depth: 1,
  branchRefs: [{ branch }],
});
const card = (o: { notAssignedToMe: boolean; assignee?: boolean }): WorkItemCard =>
  ({
    id: 7,
    type: "Product Backlog Item",
    title: "t",
    state: "Committed",
    category: "InProgress",
    level: "requirement",
    tags: ["small", "large"],
    fields: {},
    rows: [row(11, true, "mine"), row(12, false, "theirs")],
    unreadableChildren: 0,
    pullRequestRefs: [],
    ownBranchRefs: [],
    notAssignedToMe: o.notAssignedToMe,
    ...(o.assignee === false ? {} : { assignee: { id: "x", displayName: "Ana" } }),
  }) as unknown as WorkItemCard;
const ctx = (alertOwner: AlertOwner): AlertContext => ({
  settings: { workItems: RULES, pullRequests: {} as never, alwaysShowAlerts: false, alertOwner },
  process: { bugTypes: ["Bug"], types: [] },
  pullRequests: { linked: { status: "unknown" } } as never,
});
const summary = (c: WorkItemCard, owner: AlertOwner) =>
  alertsOfCard(c, ctx(owner)).map((a) => `${a.rule}:${a.fix?.itemId ?? ""}`);

describe("rules.alertOwner", () => {
  it("shared: someone else's item listed for my task keeps every alert", () => {
    expect(summary(card({ notAssignedToMe: true }), "shared")).toEqual([
      "taskBranchNotLinked:11",
      "taskBranchNotLinked:12",
      "tagGroups:",
    ]);
  });
  it("assignee: someone else's item keeps only the alerts about my tasks", () => {
    expect(summary(card({ notAssignedToMe: true }), "assignee")).toEqual([
      "taskBranchNotLinked:11",
    ]);
  });
  it("assignee: the owner keeps every alert, other people's tasks included", () => {
    expect(summary(card({ notAssignedToMe: false }), "assignee")).toHaveLength(3);
  });
  it("assignee: an item with no owner is shared", () => {
    expect(summary(card({ notAssignedToMe: true, assignee: false }), "assignee")).toHaveLength(3);
  });
});
