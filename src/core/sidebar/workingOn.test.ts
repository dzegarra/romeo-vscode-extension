import { describe, expect, it } from "vitest";
import { known, UNKNOWN } from "./inputs";
import { AS_OF, branchFacts } from "./testing/facts";
import { workingOn } from "./workingOn";

const card = (id: number, ...branches: string[]) => ({
  id,
  branchRefs: branches.map((branch) => ({ repoId: "repo-1", branch })),
});
const cards = [card(12, "feature/pay"), card(13), card(14, "feature/tax")];
const ref = (branch: string) => ({ repoId: "repo-1", branch });

describe("workingOn (010 T056, FR-007)", () => {
  it("the items of this window's branch go to here (a linked branch)", () => {
    const b = branchFacts({ current: known(ref("feature/pay"), AS_OF) });
    expect(workingOn(cards, b)).toEqual({ here: [12], worktree: [] });
  });

  it("an id in the branch name counts when nothing is linked (007's rule)", () => {
    const b = branchFacts({ current: known(ref("bug_13"), AS_OF) });
    expect(workingOn(cards, b).here).toEqual([13]);
  });

  it("the items of other worktrees go to worktree, minus those already here", () => {
    const b = branchFacts({
      current: known(ref("feature/pay"), AS_OF),
      worktrees: known(
        [
          { ...ref("feature/pay"), path: "/a" },
          { ...ref("feature/tax"), path: "/b" },
          { ...ref("feature/tax-2"), path: "/c" },
        ],
        AS_OF,
      ),
    });
    expect(workingOn(cards, b)).toEqual({ here: [12], worktree: [14] });
  });

  it("no repository open (null) or unknown sources give an empty list", () => {
    expect(workingOn(cards, branchFacts())).toEqual({ here: [], worktree: [] });
    expect(workingOn(cards, { current: UNKNOWN, worktrees: UNKNOWN })).toEqual({
      here: [],
      worktree: [],
    });
  });

  it("a branch of no listed item adds nothing", () => {
    const b = branchFacts({ current: known(ref("main"), AS_OF) });
    expect(workingOn(cards, b).here).toEqual([]);
  });
});
