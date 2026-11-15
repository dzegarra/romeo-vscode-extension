import { describe, expect, it } from "vitest";
import { parsePorcelain } from "./porcelain";

describe("git worktree list --porcelain (007 T011)", () => {
  it("reads worktree, HEAD, branch and detached blocks", () => {
    const text = [
      "worktree /home/me/repo",
      "HEAD 1111111111111111111111111111111111111111",
      "branch refs/heads/main",
      "",
      "worktree /home/me/wt",
      "HEAD 2222222222222222222222222222222222222222",
      "branch refs/heads/sidebar/12-ci-fail",
      "",
      "worktree /home/me/detached",
      "HEAD 3333333333333333333333333333333333333333",
      "detached",
      "",
    ].join("\n");
    expect(parsePorcelain(text)).toEqual([
      { path: "/home/me/repo", branch: "main" },
      { path: "/home/me/wt", branch: "sidebar/12-ci-fail" },
      { path: "/home/me/detached" },
    ]);
  });

  it("a bare repository block and Windows paths", () => {
    const text =
      "worktree C:/src/repo.git\nbare\n\nworktree C:\\src\\wt\r\nHEAD abc\r\nbranch refs/heads/x\r\n";
    expect(parsePorcelain(text)).toEqual([{ path: "C:\\src\\wt", branch: "x" }]);
  });

  it("nothing: no worktree", () => {
    expect(parsePorcelain("")).toEqual([]);
  });
});
