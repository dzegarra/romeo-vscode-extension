import { describe, expect, it } from "vitest";
import { teamBacklogOf } from "../../../test/support/processFixtures";
import {
  blankMenuContext,
  flagKey,
  MENU_FLAGS,
  menuContext,
  menuLevelOf,
  menuStateKey,
  menuTargetId,
  menuTargetKey,
  parseMenuTarget,
  type MenuTarget,
} from "./target";

const item: MenuTarget = { kind: "workItem", id: 24, level: "requirement", typeName: "Story" };
const pr: MenuTarget = { kind: "pullRequest", key: "repo-1/57", id: 57, workItems: [24, 31] };
const branch: MenuTarget = { kind: "branch", repoId: "repo-1", name: "feature/24-x", workItem: 24 };

describe("menuLevelOf (FR-001, FR-004)", () => {
  it("reads the level from the team's backlog, never from a type name", () => {
    const agile = teamBacklogOf("agile");
    expect(menuLevelOf(agile, "Feature")).toBe("portfolio");
    expect(menuLevelOf(agile, "User Story")).toBe("requirement");
    expect(menuLevelOf(agile, "Task")).toBe("task");
    expect(menuLevelOf(agile, "bug")).toBe("bug");
  });

  it("is other for a type on no level, and when the team is not known", () => {
    expect(menuLevelOf(teamBacklogOf("agile"), "Nonexistent")).toBe("other");
    expect(menuLevelOf(undefined, "Task")).toBe("other");
  });
});

describe("menuContext (FR-001)", () => {
  it("writes every key on every kind of target, so a nested row inherits nothing", () => {
    const keys = Object.keys(blankMenuContext()).sort();
    for (const target of [item, pr, branch])
      expect(Object.keys(menuContext(target, {})).sort()).toEqual(keys);
  });

  it("writes a flag only when it is true, as ado<Flag>", () => {
    const ctx = menuContext(item, { canCheckout: true });
    expect(ctx["adoCanCheckout"]).toBe(true);
    expect(ctx["adoCanRebase"]).toBe(false);
    expect(flagKey("prOpen")).toBe("adoPrOpen");
    expect(MENU_FLAGS.every((f) => `ado${f.charAt(0).toUpperCase()}${f.slice(1)}` in ctx)).toBe(
      true,
    );
  });

  it("says the work items of a pull request and the default branch", () => {
    const ctx = menuContext(pr, { defaultBranch: "main" });
    expect(ctx).toMatchObject({
      adoKind: "pullRequest",
      adoId: 57,
      adoKey: "repo-1/57",
      adoWorkItems: [24, 31],
      adoHasWorkItem: true,
      adoDefaultBranch: "main",
      preventDefaultContextMenuItems: true,
    });
    expect(menuContext(item, {})["adoHasWorkItem"]).toBe(true);
    expect(menuContext(branch, {})).toMatchObject({ adoHasWorkItem: true, adoWorkItem: 24 });
    expect(menuContext({ ...branch, workItem: undefined } as MenuTarget, {})).toMatchObject({
      adoHasWorkItem: false,
    });
  });
});

describe("parseMenuTarget", () => {
  it("gives back the target a context was made from", () => {
    for (const target of [item, pr, branch])
      expect(parseMenuTarget(menuContext(target, {}))).toEqual(target);
  });

  it("a branch without a work item has none", () => {
    const bare: MenuTarget = { kind: "branch", repoId: "r", name: "b" };
    expect(parseMenuTarget(menuContext(bare, {}))).toEqual(bare);
  });

  it("an unknown level is other", () => {
    expect(
      parseMenuTarget({ adoKind: "workItem", adoId: 3, adoLevel: "epic", adoTypeName: 5 }),
    ).toEqual({ kind: "workItem", id: 3, level: "other", typeName: "" });
  });

  it("refuses what is not a menu of ours or has a bad field", () => {
    for (const bad of [
      undefined,
      null,
      "x",
      blankMenuContext(),
      { adoKind: "workItem", adoId: "24" },
      { adoKind: "workItem", adoId: 0 },
      { adoKind: "workItem", adoId: 1.5 },
      { adoKind: "pullRequest", adoId: 5, adoKey: "no-slash" },
      { adoKind: "pullRequest", adoId: 0, adoKey: "r/5" },
      { adoKind: "branch", adoRepoId: "", adoBranch: "x" },
      { adoKind: "branch", adoRepoId: "r", adoBranch: "" },
    ])
      expect(parseMenuTarget(bad)).toBeUndefined();
  });

  it("drops a bad work item id of a pull request or branch instead of refusing", () => {
    expect(
      parseMenuTarget({
        adoKind: "pullRequest",
        adoId: 5,
        adoKey: "r/5",
        adoWorkItems: [1, "x", -2, 3],
      }),
    ).toEqual({ kind: "pullRequest", key: "r/5", id: 5, workItems: [1, 3] });
  });
});

describe("menuTargetId and menuTargetKey (004 behavior kept)", () => {
  it("act only on a work item with a valid id", () => {
    expect(menuTargetId(menuContext(item, {}))).toBe(24);
    for (const bad of [
      undefined,
      null,
      "24",
      blankMenuContext(),
      { adoKind: "workItem", adoId: -1 },
    ])
      expect(menuTargetId(bad)).toBeUndefined();
    expect(menuTargetId({ adoKind: "workItem", adoId: 7 })).toBe(7);
  });

  it("act only on a pull request with a valid key", () => {
    expect(menuTargetKey(menuContext(pr, {}))).toBe("repo-1/57");
    for (const bad of [
      undefined,
      menuContext(item, {}),
      { adoKind: "pullRequest", adoKey: "a b/5" },
      { adoKind: "pullRequest", adoKey: "r/0" },
      { adoKind: "pullRequest", adoKey: "r/5/6" },
    ])
      expect(menuTargetKey(bad)).toBeUndefined();
  });
});

describe("menuStateKey", () => {
  it("is kind:id", () => {
    expect(menuStateKey("workItem", 24)).toBe("workItem:24");
  });
});
