import { describe, expect, it } from "vitest";
import { branchProblem, worktreePath } from "./worktree";

describe("worktreePath (plan, Write slice)", () => {
  it("a sibling folder of the repository: <repo>.worktrees/<branch>", () => {
    expect(worktreePath("/home/u/code/playground", "sidebar/12-review")).toBe(
      "/home/u/code/playground.worktrees/sidebar/12-review",
    );
  });

  it("ignores a trailing separator and keeps a Windows root's separators", () => {
    expect(worktreePath("/home/u/playground/", "fix")).toBe("/home/u/playground.worktrees/fix");
    expect(worktreePath("C:\\code\\playground", "fix")).toBe("C:\\code\\playground.worktrees\\fix");
  });
});

describe("branchProblem", () => {
  it("accepts ordinary branch names", () => {
    expect(branchProblem("sidebar/12-review")).toBeUndefined();
  });

  it.each(["", "../x", "a/../b", "/abs", "a\\..\\b", "-rf"])("refuses %j", (b) => {
    expect(branchProblem(b)).toBeDefined();
  });
});
