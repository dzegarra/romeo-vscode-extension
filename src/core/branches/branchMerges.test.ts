import { describe, expect, it } from "vitest";
import {
  mergedPullRequestOfMessage,
  mergesBetween,
  mergesOfCommits,
  type BranchMerge,
} from "./branchMerges";

describe("merges of a watched branch (FR-003)", () => {
  it("reads the PR of a squash merge message only in the form 'Merged PR n: ...'", () => {
    expect(mergedPullRequestOfMessage("Merged PR 14002: [67560] Fix the thing")).toBe(14002);
    expect(mergedPullRequestOfMessage("Merged PR 14002: x\nbody")).toBe(14002);
    expect(mergedPullRequestOfMessage("Merge branch main into feature")).toBeUndefined();
    expect(mergedPullRequestOfMessage('Revert "Merged PR 14002: x"')).toBeUndefined();
    expect(mergedPullRequestOfMessage("Merged pull request 14002")).toBeUndefined();
    expect(mergedPullRequestOfMessage(undefined)).toBeUndefined();
  });

  it("keeps the merges among the commits, with the committer date and the title", () => {
    expect(
      mergesOfCommits([
        {
          commitId: "c3",
          comment: "Merged PR 14054: b",
          committer: { date: "2026-10-28T10:00:00Z" },
        },
        {
          commitId: "c2",
          comment: "Some other commit",
          committer: { date: "2026-10-27T10:00:00Z" },
        },
        { commitId: "c1", comment: "Merged PR 14002: a", author: { date: "2026-10-26T10:00:00Z" } },
        { commitId: "c0", comment: "Merged PR 1: no date" },
      ]),
    ).toEqual([
      { pullRequestId: 14054, at: "2026-10-28T10:00:00Z", commit: "c3", title: "b" },
      { pullRequestId: 14002, at: "2026-10-26T10:00:00Z", commit: "c1", title: "a" },
    ]);
  });

  describe("mergesBetween", () => {
    const merges: BranchMerge[] = ["d", "c", "b", "a"].map((commit, i) => ({
      pullRequestId: 4 - i,
      at: "2026-10-28T10:00:00Z",
      commit,
    }));

    it("is after the previous head up to the head, newest first", () => {
      expect(mergesBetween(merges, "a", "d")?.map((m) => m.pullRequestId)).toEqual([4, 3, 2]);
      expect(mergesBetween(merges, "c", "d")?.map((m) => m.pullRequestId)).toEqual([4]);
    });

    it("is empty for the same head, and undefined when it cannot be told", () => {
      expect(mergesBetween(merges, "c", "c")).toEqual([]);
      expect(mergesBetween(merges, "zz", "d")).toBeUndefined();
      expect(mergesBetween(merges, "a", "zz")).toBeUndefined();
      expect(mergesBetween(merges, "d", "a")).toBeUndefined();
    });
  });
});
