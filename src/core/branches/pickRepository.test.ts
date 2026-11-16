import { describe, expect, it } from "vitest";
import { pickRepository, type RepositoryRoot } from "./pickRepository";

const a: RepositoryRoot = { root: "/w/a", hasBranch: true };
const b: RepositoryRoot = { root: "/w/b", hasBranch: true };
const detached: RepositoryRoot = { root: "/w/d", hasBranch: false };

describe("pickRepository (011 T006)", () => {
  it("the repository of the active editor's file wins", () => {
    expect(pickRepository([a, b], "/w/b/src/x.ts", "/w/a")).toBe(b);
  });

  it("no active file: the first folder's repository when it has a branch", () => {
    expect(pickRepository([b, a], undefined, "/w/a")).toBe(a);
  });

  it("the first folder's repository has no branch: the first repository with a branch", () => {
    expect(pickRepository([detached, b], undefined, "/w/d")).toBe(b);
  });

  it("an active file outside every repository falls back to the folder rule", () => {
    expect(pickRepository([a, b], "/elsewhere/x.ts", "/w/b")).toBe(b);
  });

  it("none gives undefined", () => {
    expect(pickRepository([], "/w/a/x.ts", "/w/a")).toBeUndefined();
    expect(pickRepository([detached], undefined, "/w/d")).toBeUndefined();
  });

  it("the deepest root wins when roots nest", () => {
    const outer: RepositoryRoot = { root: "/w", hasBranch: true };
    const inner: RepositoryRoot = { root: "/w/sub", hasBranch: true };
    expect(pickRepository([outer, inner], "/w/sub/x.ts", undefined)).toBe(
      inner,
    );
    expect(pickRepository([outer, inner], undefined, "/w/sub")).toBe(inner);
  });

  it("paths compare case-insensitively, ignoring trailing separators and backslashes", () => {
    const win: RepositoryRoot = { root: "C:\\Src\\Repo\\", hasBranch: true };
    expect(pickRepository([win], "c:/src/repo/file.ts", undefined)).toBe(win);
    expect(pickRepository([win], undefined, "C:/SRC/repo")).toBe(win);
  });

  it("a sibling with a common prefix is not inside", () => {
    expect(pickRepository([a], "/w/ab/x.ts", undefined)).toBe(a); // falls to first with a branch
    expect(
      pickRepository(
        [{ root: "/w/a", hasBranch: false }],
        "/w/ab/x.ts",
        undefined,
      ),
    ).toBeUndefined();
  });
});
