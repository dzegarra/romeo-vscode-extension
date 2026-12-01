import { describe, expect, it } from "vitest";
import { known, UNKNOWN } from "./inputs";
import { AS_OF, branchFacts, pullRequest } from "./testing/facts";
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

describe("workingOn with pull requests and settings (019 FR-005..007)", () => {
  const prOf = (branch: string, ids: number[], extra = {}) =>
    pullRequest({ sourceBranch: `refs/heads/${branch}`, workItemIds: ids, ...extra });
  const facts = (...prs: ReturnType<typeof pullRequest>[]) => ({
    mine: known(prs, AS_OF),
    linked: known({}, AS_OF),
  });
  const here = branchFacts({ current: known(ref("main"), AS_OF) });

  it("an active PR whose source branch is checked out marks its items (mine)", () => {
    const b = branchFacts({ current: known(ref("topic"), AS_OF) });
    expect(workingOn(cards, b, { pullRequests: facts(prOf("topic", [13, 99])) })).toEqual({
      here: [13],
      worktree: [],
    });
  });

  it("a linked PR counts, in a worktree it marks worktree, here wins", () => {
    const b = branchFacts({
      current: known(ref("topic"), AS_OF),
      worktrees: known([{ ...ref("other"), path: "/w" }], AS_OF),
    });
    const pr = prOf("other", [13, 14]);
    const mineHere = prOf("topic", [14]);
    const pullRequests = {
      mine: known([mineHere], AS_OF),
      linked: known({ [pr.key]: pr }, AS_OF),
    };
    expect(workingOn(cards, b, { pullRequests })).toEqual({ here: [14], worktree: [13] });
  });

  it("completed PRs and other repositories do not count; the repo compares without case", () => {
    const b = branchFacts({ current: known(ref("topic"), AS_OF) });
    const done = prOf("topic", [13], { status: "completed" });
    const other = prOf("topic", [14], { repoId: "repo-2" });
    expect(workingOn(cards, b, { pullRequests: facts(done, other) }).here).toEqual([]);
    const upper = prOf("topic", [13], { repoId: "REPO-1" });
    expect(workingOn(cards, b, { pullRequests: facts(upper) }).here).toEqual([13]);
  });

  it("PR matches follow the itemsOfBranch matches, without duplicates", () => {
    const b = branchFacts({ current: known(ref("feature/pay"), AS_OF) });
    expect(
      workingOn(cards, b, { pullRequests: facts(prOf("feature/pay", [14, 12])) }).here,
    ).toEqual([12, 14]);
  });

  it("showWorktrees off: no worktree level, PR matches included", () => {
    const b = branchFacts({
      current: known(ref("main"), AS_OF),
      worktrees: known(
        [
          { ...ref("feature/tax"), path: "/a" },
          { ...ref("other"), path: "/b" },
        ],
        AS_OF,
      ),
    });
    const pullRequests = facts(prOf("other", [13]));
    expect(workingOn(cards, b, { pullRequests })).toEqual({ here: [], worktree: [14, 13] });
    expect(workingOn(cards, b, { pullRequests, showWorktrees: false }).worktree).toEqual([]);
  });

  it("includeLinked off: only linked branches of the card count", () => {
    const b = branchFacts({ current: known(ref("bug_13"), AS_OF) });
    const pullRequests = facts(prOf("bug_13", [14]));
    expect(workingOn(cards, b, { pullRequests }).here).toEqual([13, 14]);
    expect(workingOn(cards, b, { pullRequests, includeLinked: false }).here).toEqual([]);
    const linked = branchFacts({ current: known(ref("feature/pay"), AS_OF) });
    expect(workingOn(cards, linked, { pullRequests, includeLinked: false }).here).toEqual([12]);
  });

  it("no repository: none, even with PRs", () => {
    expect(workingOn(cards, branchFacts(), { pullRequests: facts(prOf("topic", [13])) })).toEqual({
      here: [],
      worktree: [],
    });
    expect(workingOn(cards, here, { pullRequests: facts() })).toEqual({ here: [], worktree: [] });
  });
});
