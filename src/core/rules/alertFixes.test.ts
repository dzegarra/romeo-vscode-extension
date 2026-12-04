import { describe, expect, it } from "vitest";
import { alertFixes, fixWrites } from "./alertFixes";

describe("alertFixes", () => {
  it("offers one fix per alert that has one, in the order of the alerts", () => {
    const fixes = alertFixes(1, [
      { rule: "taskBranchNotLinked", message: "a", fix: { branch: "feature/x", itemId: 5 } },
      { rule: "taskPullRequestNotLinked", message: "b", fix: { prId: 7, itemId: 5 } },
      { rule: "duplicates", message: "c", fix: { itemId: 9 } },
      { rule: "pullRequestTask", message: "d", fix: { prId: 8, itemId: 4 } },
      { rule: "noTasksWhenStarted", message: "e", fix: { createTask: true } },
    ]);
    expect(fixes.map((c) => c.fix)).toEqual([
      { kind: "linkBranch", branch: "feature/x", taskId: 5 },
      { kind: "linkPullRequest", pullRequestId: 7, taskId: 5 },
      { kind: "openItem", id: 9 },
      { kind: "changeState", id: 4 },
      { kind: "createTask" },
    ]);
    expect(fixes[0]).toEqual({
      label: "Link branch feature/x to #1",
      detail: "a",
      fix: { kind: "linkBranch", branch: "feature/x", taskId: 5 },
    });
  });

  it("offers Fill <field> next to an empty required field only when a fill entry applies (029)", () => {
    const alerts = [
      { rule: "requiredFields" as const, message: '"Fix" is empty', fix: { field: "Fix" } },
    ];
    expect(alertFixes(1, alerts, (f) => f === "Fix")).toEqual([
      {
        label: "Fill Fix",
        detail: '"Fix" is empty',
        fix: { kind: "fill", field: "Fix" },
      },
    ]);
    expect(alertFixes(1, alerts, () => false)).toEqual([]);
    expect(alertFixes(1, alerts)).toEqual([]);
  });

  it("offers Clear <field> for a value left on a reopened item (029 US3)", () => {
    expect(alertFixes(1, [{ rule: "fillReopened", message: "m", fix: { field: "Fix" } }])).toEqual([
      { label: "Clear Fix", detail: "m", fix: { kind: "clear", field: "Fix" } },
    ]);
  });

  it("names the field by its label, and fixes it by its reference name", () => {
    const fix = { field: "Custom.Fix", label: "Fixed in" };
    expect(alertFixes(1, [{ rule: "fillReopened", message: "m", fix }])).toEqual([
      { label: "Clear Fixed in", detail: "m", fix: { kind: "clear", field: "Custom.Fix" } },
    ]);
    expect(
      alertFixes(1, [{ rule: "requiredFields", message: "m", fix }], () => true)[0]?.label,
    ).toBe("Fill Fixed in");
  });

  it("offers one Change the state per open task (GAP-30)", () => {
    const fixes = alertFixes(1, [
      { rule: "tasksOpenWhenFinished", message: "x", fix: { taskIds: [2, 3] } },
    ]);
    expect(fixes.map((c) => c.label)).toEqual(["Change the state of #2", "Change the state of #3"]);
  });

  it("offers nothing for an alert without a fix, or a PR with no task", () => {
    expect(
      alertFixes(1, [
        { rule: "requiredFields", message: "x" },
        { rule: "pullRequestTask", message: "no task", fix: { prId: 5 } },
      ]),
    ).toEqual([]);
  });

  it("says what a link writes", () => {
    expect(fixWrites(1, { kind: "linkBranch", branch: "b" })).toContain("Branch link");
    expect(fixWrites(1, { kind: "openItem", id: 2 })).toBeUndefined();
  });
});
