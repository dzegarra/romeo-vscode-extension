import { describe, expect, it } from "vitest";
import type { TeamPlan } from "../myWork/boardVisibility";
import type { Classified } from "../process/model";
import { findAlerts, type AlertInput, type AlertIteration, type AlertTask } from "./alerts";
import type { WorkItemRules } from "./settings";

// Ported from the old project's rules/alerts.test.ts, adapted to categories (025 FR-002): the states
// are named here only as test data; the code decides on their category.

const EFFORT = "Custom.Effort";
const ALL: WorkItemRules = {
  tasksOpenWhenFinished: true,
  taskBranchNotLinked: true,
  taskPullRequestNotLinked: true,
  pullRequestTask: { enabled: true, titlePattern: /PR|Pull Request/i },
  noTasksWhenStarted: true,
  duplicates: true,
  notInSprintPlan: true,
  requiredFields: [{ types: ["Story"], states: [], referenceNames: [EFFORT, "Custom.Days"] }],
  tagGroups: [],
};
const only = (patch: Partial<WorkItemRules>): WorkItemRules => ({
  tasksOpenWhenFinished: false,
  taskBranchNotLinked: false,
  taskPullRequestNotLinked: false,
  pullRequestTask: { enabled: false, titlePattern: undefined },
  noTasksWhenStarted: false,
  duplicates: false,
  notInSprintPlan: false,
  requiredFields: [],
  tagGroups: [],
  ...patch,
});

const task = (
  id: number,
  title: string,
  state: string,
  category: Classified,
  pullRequestIds: number[] = [],
  branches: string[] = [],
): AlertTask => ({ id, title, state, category, pullRequestIds, branches });
const DONE = task(900, "Analysis", "Done", "Completed");

/** A started item with one closed task and everything read: nothing to say. */
const story = (o: Partial<AlertInput> = {}): AlertInput => ({
  type: "Story",
  state: "Active",
  category: "InProgress",
  tags: [],
  fields: { [EFFORT]: 5, "Custom.Days": 2 },
  knownFields: new Set([EFFORT.toLowerCase(), "custom.days"]),
  tasks: [DONE],
  tasksKnown: true,
  pullRequests: [],
  branches: [],
  linkedPullRequestIds: [],
  ...o,
});
const rulesOf = (i: AlertInput, r: WorkItemRules = ALL) => findAlerts(i, r).map((a) => a.rule);

describe("findAlerts", () => {
  it("finds nothing in a correct item, and nothing with every rule off", () => {
    expect(findAlerts(story(), ALL)).toEqual([]);
    expect(
      findAlerts(
        story({ category: "Completed", tasks: [task(1, "x", "To Do", "Proposed")] }),
        only({}),
      ),
    ).toEqual([]);
  });

  describe("tasksOpenWhenFinished", () => {
    const tasks = [
      task(1, "Widget", "Done", "Completed"),
      task(2, "Tests", "Active", "InProgress"),
      task(3, "Old", "Removed", "Removed"),
    ];
    it("flags a finished item (Resolved or Completed) with open tasks", () => {
      const r = only({ tasksOpenWhenFinished: true });
      const [alert] = findAlerts(story({ state: "Resolved", category: "Resolved", tasks }), r);
      expect(alert).toEqual({
        rule: "tasksOpenWhenFinished",
        message: "Is Resolved but 1 task is not done: 2 Tests (Active)",
        fix: { taskIds: [2] },
      });
      expect(rulesOf(story({ category: "Completed", tasks }), r)).toEqual([
        "tasksOpenWhenFinished",
      ]);
      expect(rulesOf(story({ category: "InProgress", tasks }), r)).toEqual([]);
    });
    it("counts several open tasks", () => {
      const many = [task(1, "A", "x", "Proposed"), task(2, "B", "x", "InProgress")];
      const [a] = findAlerts(
        story({ category: "Completed", tasks: many }),
        only({ tasksOpenWhenFinished: true }),
      );
      expect(a?.message).toBe("Is Active but 2 tasks are not done: 1 A (x), 2 B (x)");
      expect(a?.fix).toEqual({ taskIds: [1, 2] });
    });
    it("does not count a task whose category is unknown", () => {
      const r = only({ tasksOpenWhenFinished: true });
      expect(
        rulesOf(story({ category: "Completed", tasks: [task(1, "A", "?", "Unknown")] }), r),
      ).toEqual([]);
    });
  });

  describe("taskBranchNotLinked", () => {
    const r = only({ taskBranchNotLinked: true });
    const B = "feature/1-widget";
    it("flags the branch of an open task that the item does not link, once per branch", () => {
      const tasks = [
        task(1, "A", "x", "Proposed", [], [B, B]),
        task(2, "B", "x", "Proposed", [], ["other"]),
      ];
      expect(findAlerts(story({ tasks }), r)).toEqual([
        {
          rule: "taskBranchNotLinked",
          message: `Branch ${B} of task 1 is not linked to this work item`,
          subject: "1",
          fix: { branch: B, itemId: 1 },
        },
        {
          rule: "taskBranchNotLinked",
          message: "Branch other of task 2 is not linked to this work item",
          subject: "2",
          fix: { branch: "other", itemId: 2 },
        },
      ]);
    });
    it("is silent when linked, for closed tasks, for finished or closed items, and when unread", () => {
      const t = [task(1, "A", "x", "Proposed", [], [B])];
      expect(rulesOf(story({ tasks: t, branches: [B] }), r)).toEqual([]);
      expect(rulesOf(story({ tasks: [task(1, "A", "x", "Completed", [], [B])] }), r)).toEqual([]);
      expect(rulesOf(story({ tasks: t, category: "Completed" }), r)).toEqual([]);
      expect(rulesOf(story({ tasks: t, category: "Removed" }), r)).toEqual([]);
      const unread = { ...story({ tasks: t }), branches: undefined };
      expect(rulesOf(unread, r)).toEqual([]);
    });
  });

  describe("taskPullRequestNotLinked", () => {
    const r = only({ taskPullRequestNotLinked: true });
    const pr = (id: number, status: "active" | "abandoned" = "active") => ({
      id,
      status,
      isDraft: false,
    });
    it("flags the PR of an open task that the item does not link, once per PR", () => {
      const tasks = [task(1, "A", "x", "Proposed", [7, 7]), task(2, "B", "x", "Proposed", [7, 8])];
      const alerts = findAlerts(story({ tasks, pullRequests: [pr(7), pr(8)] }), r);
      expect(alerts).toEqual([
        {
          rule: "taskPullRequestNotLinked",
          message: "PR 7 of task 1 is not linked to this work item",
          subject: "1",
          fix: { prId: 7, itemId: 1 },
        },
        {
          rule: "taskPullRequestNotLinked",
          message: "PR 8 of task 2 is not linked to this work item",
          subject: "2",
          fix: { prId: 8, itemId: 2 },
        },
      ]);
    });
    it("is silent when linked, abandoned, closed task, finished item, or unread", () => {
      const tasks = [task(1, "A", "x", "Proposed", [7])];
      expect(
        rulesOf(story({ tasks, linkedPullRequestIds: [7], pullRequests: [pr(7)] }), r),
      ).toEqual([]);
      expect(rulesOf(story({ tasks, pullRequests: [pr(7, "abandoned")] }), r)).toEqual([]);
      expect(
        rulesOf(story({ tasks: [task(1, "A", "x", "Completed", [7])], pullRequests: [pr(7)] }), r),
      ).toEqual([]);
      expect(rulesOf(story({ tasks, category: "Resolved", pullRequests: [pr(7)] }), r)).toEqual([]);
      expect(rulesOf({ ...story({ tasks }), pullRequests: undefined }, r)).toEqual([]);
    });
  });

  describe("pullRequestTask", () => {
    const r = only({ pullRequestTask: { enabled: true, titlePattern: /PR|Pull Request/i } });
    const pub = (id: number) => ({ id, status: "active" as const, isDraft: false });
    it("wants a task for each published PR", () => {
      expect(findAlerts(story({ pullRequests: [pub(5)] }), r)).toEqual([
        {
          rule: "pullRequestTask",
          message: "PR 5 has no PR task",
          subject: "5",
          fix: { prId: 5 },
        },
      ]);
      expect(
        rulesOf(story({ pullRequests: [{ id: 5, status: "abandoned", isDraft: false }] }), r),
      ).toEqual([]);
      expect(
        rulesOf(
          story({ pullRequests: [pub(5)], tasks: [task(9, "Update", "x", "InProgress", [5])] }),
          r,
        ),
      ).toEqual([]);
    });
    it("is silent for drafts and completed PRs without a task", () => {
      expect(
        rulesOf(story({ pullRequests: [{ id: 5, status: "active", isDraft: true }] }), r),
      ).toEqual([]);
      expect(
        rulesOf(story({ pullRequests: [{ id: 5, status: "completed", isDraft: false }] }), r),
      ).toEqual([]);
    });
    it("expects the task of a published PR in progress", () => {
      const [a] = findAlerts(
        story({ pullRequests: [pub(5)], tasks: [task(9, "Any", "To Do", "Proposed", [5])] }),
        r,
      );
      expect(a?.message).toBe("PR 5 is published but its task 9 is To Do (should be in progress)");
      expect(a?.fix).toEqual({ prId: 5, itemId: 9 });
    });
    it("expects the task of a completed PR completed", () => {
      const pullRequests = [{ id: 5, status: "completed" as const, isDraft: false }];
      const [a] = findAlerts(
        story({ pullRequests, tasks: [task(9, "PR", "Active", "InProgress", [5])] }),
        r,
      );
      expect(a?.message).toBe("PR 5 is completed but its task 9 is Active (should be completed)");
      expect(
        rulesOf(story({ pullRequests, tasks: [task(9, "PR", "Done", "Completed", [5])] }), r),
      ).toEqual([]);
    });
    it("flags every open task of a completed PR, even beside a completed one", () => {
      const pullRequests = [{ id: 14502, status: "completed" as const, isDraft: false }];
      const tasks = [
        task(69021, "Fix", "Done", "Completed", [14502]),
        task(69033, "PR", "In Progress", "InProgress", [14502]),
      ];
      const alerts = findAlerts(story({ pullRequests, tasks }), r);
      expect(alerts.map((a) => [a.message, a.subject, a.fix])).toEqual([
        [
          "PR 14502 is completed but its task 69033 is In Progress (should be completed)",
          "14502/69033",
          { prId: 14502, itemId: 69033 },
        ],
      ]);
    });
    it("matches each PR with its own task", () => {
      const pullRequests = [
        { id: 13770, status: "completed" as const, isDraft: false },
        pub(13765),
      ];
      const tasks = [
        task(60985, "generic", "Done", "Completed", [13770]),
        task(60984, "update", "Active", "InProgress", [13765]),
      ];
      expect(findAlerts(story({ pullRequests, tasks }), r)).toEqual([]);
    });
    it("falls back to an unlinked task titled as the PR task, once", () => {
      const tasks = [
        task(9, "Create PR", "To Do", "Proposed"),
        task(10, "Write docs", "Active", "InProgress"),
      ];
      const alerts = findAlerts(story({ pullRequests: [pub(1), pub(2)], tasks }), r);
      expect(alerts.map((a) => [a.rule, a.fix?.prId, a.fix?.itemId])).toEqual([
        ["pullRequestTask", 1, 9],
        ["pullRequestTask", 2, undefined],
      ]);
    });
    it("does not mistake other tasks for it, nor use the title when the pattern is off", () => {
      const tasks = [task(9, "Write docs", "Active", "InProgress")];
      expect(findAlerts(story({ pullRequests: [pub(5)], tasks }), r).map((a) => a.message)).toEqual(
        ["PR 5 has no PR task"],
      );
      const off = only({ pullRequestTask: { enabled: true, titlePattern: undefined } });
      expect(
        findAlerts(
          story({ pullRequests: [pub(5)], tasks: [task(9, "PR", "x", "Proposed")] }),
          off,
        ).map((a) => a.message),
      ).toEqual(["PR 5 has no PR task"]);
    });
    it("is silent when the PRs were not read", () => {
      expect(rulesOf({ ...story(), pullRequests: undefined }, r)).toEqual([]);
    });
  });

  describe("noTasksWhenStarted", () => {
    const r = only({ noTasksWhenStarted: true });
    it("flags a started item with no task, removed ones not counted", () => {
      expect(findAlerts(story({ tasks: [task(1, "Old", "Removed", "Removed")] }), r)).toEqual([
        {
          rule: "noTasksWhenStarted",
          message: "Is Active but has no tasks (team rule: create them when the work starts)",
          fix: { createTask: true },
        },
      ]);
    });
    it("is silent before the work starts, once finished, with a task, or with children unread", () => {
      for (const category of ["Proposed", "Resolved", "Completed", "Removed"] as const)
        expect(rulesOf(story({ category, tasks: [] }), r)).toEqual([]);
      expect(rulesOf(story({ tasks: [task(1, "W", "x", "Proposed")] }), r)).toEqual([]);
      expect(rulesOf(story({ tasks: [], tasksKnown: false }), r)).toEqual([]);
    });
  });

  describe("duplicates", () => {
    const r = only({ duplicates: true });
    const S122 = { path: "P\\R3\\Sprint 122", name: "Sprint 122" };
    const S123 = { path: "P\\R3\\Sprint 123", name: "Sprint 123" };
    const other = (
      state: string,
      iteration: AlertIteration = S122,
      role: "original" | "duplicate" = "original",
      id = 9,
    ) => ({
      id,
      state,
      iteration,
      role,
    });
    it("is silent together, in the same state (case ignored), or when nothing was read", () => {
      expect(rulesOf(story({ iteration: S122, duplicates: [other("Active")] }), r)).toEqual([]);
      expect(rulesOf(story({ iteration: S122, duplicates: [other("active")] }), r)).toEqual([]);
      expect(rulesOf(story({ iteration: S122 }), r)).toEqual([]);
    });
    it("expects the iteration of the original, and says when one is not planned", () => {
      expect(
        findAlerts(story({ iteration: S122, duplicates: [other("Active", S123)] }), r),
      ).toEqual([
        {
          rule: "duplicates",
          message: "Not planned with its original #9: it is in Sprint 123, this one in Sprint 122",
          subject: "9",
          fix: { itemId: 9 },
        },
      ]);
      const [a] = findAlerts(
        story({ iteration: S122, duplicates: [other("Active", { path: "P" })] }),
        r,
      );
      expect(a?.message).toBe(
        "Not planned with its original #9: it is not planned, this one in Sprint 122",
      );
    });
    it("expects the same state", () => {
      expect(findAlerts(story({ iteration: S122, duplicates: [other("Done")] }), r)).toEqual([
        {
          rule: "duplicates",
          message: "Is Active but its original #9 is Done (should be in the same state category)",
          subject: "9",
          fix: { itemId: 9 },
        },
      ]);
    });
    it("compares the categories when both are known", () => {
      const cat = (state: string, category: Classified) => ({
        ...other(state),
        category,
      });
      // Approved and Committed are both InProgress: the same.
      expect(
        rulesOf(
          story({
            state: "Approved",
            iteration: S122,
            duplicates: [cat("Committed", "InProgress")],
          }),
          r,
        ),
      ).toEqual([]);
      const [a] = findAlerts(
        story({ iteration: S122, duplicates: [cat("Ready-to-Test", "Completed")] }),
        r,
      );
      expect(a?.message).toBe(
        "Is Active but its original #9 is Ready-to-Test (should be in the same state category)",
      );
      // An unknown category on either side: the names are compared.
      expect(
        rulesOf(story({ iteration: S122, duplicates: [cat("Committed", "Unknown")] }), r),
      ).toEqual(["duplicates"]);
      expect(
        rulesOf(
          story({
            category: "Unknown",
            iteration: S122,
            duplicates: [cat("Committed", "InProgress")],
          }),
          r,
        ),
      ).toEqual(["duplicates"]);
    });
    it("tells the original about each duplicate out of sync", () => {
      const duplicates = [
        other("New", S122, "duplicate", 10),
        other("Active", S123, "duplicate", 11),
        other("Active", S122, "duplicate", 12),
      ];
      expect(findAlerts(story({ iteration: S122, duplicates }), r).map((a) => a.message)).toEqual([
        "Is Active but its duplicate #10 is New (should be in the same state category)",
        "Not planned with its duplicate #11: it is in Sprint 123, this one in Sprint 122",
      ]);
    });
  });

  describe("notInSprintPlan", () => {
    const r = only({ notInSprintPlan: true });
    const AREA = "P\\Team A";
    const plans: TeamPlan[] = [
      {
        name: "Team A",
        areas: [{ value: AREA, includeChildren: true }],
        sprintPaths: ["P\\R\\S1"],
      },
    ];
    const at = (path: string, extra: Partial<AlertInput> = {}) =>
      story({ areaPath: AREA, iteration: { path }, teamPlans: plans, ...extra });
    it("never flags the item itself: the sidebar lists it only where its area's team plans (004/FR-001)", () => {
      expect(findAlerts(at("P\\R\\S2"), r)).toEqual([]);
    });
    it("names only the closest owners of a task's area", () => {
      const parent: TeamPlan = {
        name: "Parent team",
        areas: [{ value: "P", includeChildren: true }],
        sprintPaths: ["P\\R\\S0"],
      };
      const t = {
        ...task(8, "T8", "Active", "InProgress"),
        areaPath: AREA,
        iterationPath: "P\\R\\S2",
      };
      const [a] = findAlerts(at("P\\R\\S1", { tasks: [t], teamPlans: [...plans, parent] }), r);
      expect(a?.message).toContain("a sprint Team A does not use");
    });
    it("is silent when selected, for a root or a folder, no owner, or unread data", () => {
      expect(rulesOf(at("P\\R\\S1"), r)).toEqual([]);
      expect(rulesOf(at("P"), r)).toEqual([]);
      expect(rulesOf(at("P\\R"), r)).toEqual([]);
      expect(
        rulesOf(
          story({ areaPath: "P\\Other", iteration: { path: "P\\R\\S2" }, teamPlans: plans }),
          r,
        ),
      ).toEqual([]);
      expect(rulesOf(story({ areaPath: AREA, iteration: { path: "P\\R\\S2" } }), r)).toEqual([]);
      expect(rulesOf(at("P\\R\\S2", { areaPath: undefined }), r)).toEqual([]);
      const unreadTeam: TeamPlan[] = [{ name: "T" }];
      expect(rulesOf(at("P\\R\\S2", { teamPlans: unreadTeam }), r)).toEqual([]);
    });
    it("flags a task planned in another team's sprint, done ones too, with a fix that shows it", () => {
      const t = (id: number, iterationPath: string, category: Classified = "InProgress") => ({
        ...task(id, `T${id}`, "Active", category),
        type: "Task",
        areaPath: AREA,
        iterationPath,
      });
      const alerts = findAlerts(
        at("P\\R\\S1", {
          tasks: [
            t(7, "P\\R\\S1"),
            t(8, "P\\B\\S9"),
            t(9, "P\\B\\S9", "Completed"),
            t(10, "P\\B\\S9", "Removed"),
          ],
        }),
        r,
      );
      const line = (id: number) => ({
        rule: "notInSprintPlan",
        message: `Task ${id} "T${id}" is in S9, a sprint Team A does not use, so no sprint board shows it. Move it to S1, like its parent, or change its area.`,
        subject: String(id),
        fix: { itemId: id },
      });
      expect(alerts).toEqual([line(8), line(9)]);
      // Another area: the parent's sprint is no answer.
      const elsewhere = findAlerts(
        at("P\\R\\S1", { tasks: [{ ...t(8, "P\\B\\S9"), areaPath: "P\\Team A\\x" }] }),
        r,
      );
      expect(elsewhere[0]?.message).toContain("Move it to a sprint of Team A, or change its area.");
      // A closed item's history is left alone.
      const closed = at("P\\R\\S1", { category: "Completed", tasks: [t(8, "P\\B\\S9")] });
      expect(findAlerts(closed, r)).toEqual([]);
    });
  });

  describe("requiredFields", () => {
    const r = only({
      requiredFields: [{ types: ["story"], states: [], referenceNames: [EFFORT, "Custom.Days"] }],
    });
    it("flags the empty listed fields of the type", () => {
      expect(findAlerts(story({ fields: { [EFFORT]: 3, "Custom.Days": "" } }), r)).toEqual([
        {
          rule: "requiredFields",
          message: '"Custom.Days" is empty',
          subject: "Custom.Days",
          fix: { field: "Custom.Days", label: "Custom.Days" },
        },
      ]);
      expect(rulesOf(story({ fields: {} }), r)).toEqual(["requiredFields", "requiredFields"]);
    });
    it("names the field by its label when the type's labels are known", () => {
      const labelOf = (ref: string) => (ref === "Custom.Days" ? "Days off" : undefined);
      expect(findAlerts(story({ fields: { [EFFORT]: 3, "Custom.Days": "" }, labelOf }), r)).toEqual(
        [
          {
            rule: "requiredFields",
            message: '"Days off" is empty',
            subject: "Custom.Days",
            fix: { field: "Custom.Days", label: "Days off" },
          },
        ],
      );
    });
    it("applies to the listed types and states only", () => {
      expect(rulesOf(story({ type: "Bug", fields: {} }), r)).toEqual([]);
      const states = only({
        requiredFields: [{ types: [], states: ["Resolved"], referenceNames: [EFFORT] }],
      });
      expect(rulesOf(story({ fields: {} }), states)).toEqual([]);
      expect(rulesOf(story({ state: "resolved", fields: {} }), states)).toEqual(["requiredFields"]);
    });
    it("ignores a field the type is not known to have, and says nothing when unknown", () => {
      expect(rulesOf(story({ fields: {}, knownFields: new Set() }), r)).toEqual([]);
      expect(rulesOf({ ...story({ fields: {} }), knownFields: undefined }, r)).toEqual([]);
    });
  });

  it("reports tag groups from the settings", () => {
    const r = only({ tagGroups: [{ name: "g", tags: ["a", "b"] }] });
    expect(findAlerts(story({ tags: ["a", "b"] }), r)).toEqual([
      { rule: "tagGroups", message: "Has 2 g tags (a, b): keep one", subject: "g" },
    ]);
  });

  describe("fillReopened (029 US3)", () => {
    const clear = (statePositions: (number | undefined)[], position: number | undefined) => [
      {
        field: "Custom.Fix",
        label: "Fix",
        value: "0.24.63+",
        states: ["Resolved", "Closed"],
        statePositions,
        position,
      },
    ];
    it("flags a value left on an item that went back before every state of the entry", () => {
      const alerts = findAlerts(story({ fillClear: clear([2, 3], 1) }), only({}));
      expect(alerts).toEqual([
        {
          rule: "fillReopened",
          message:
            'Is Active but "Fix" is still 0.24.63+ (reopened? a new value is proposed when it is Resolved or Closed again)',
          subject: "Custom.Fix",
          fix: { field: "Custom.Fix", label: "Fix" },
        },
      ]);
    });
    it("is silent in the same state, later states, Removed and unknown ones", () => {
      for (const position of [2, 3, undefined])
        expect(findAlerts(story({ fillClear: clear([2], position) }), only({}))).toEqual([]);
      expect(findAlerts(story({ fillClear: clear([undefined], 1) }), only({}))).toEqual([]);
      expect(findAlerts(story({ fillClear: [] }), only({}))).toEqual([]);
      expect(findAlerts(story(), only({}))).toEqual([]);
    });
  });
});
