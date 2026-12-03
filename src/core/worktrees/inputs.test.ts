import { describe, expect, it } from "vitest";
import type { PullRequestAnswer } from "../answers";
import type { WorkItemCard } from "../myWork/model";
import type { PullRequestFact } from "../sidebar/inputs";
import {
  activeOwnPullRequestIds,
  activeReviewsOf,
  closedReviewedPullRequests,
  knownPullRequests,
  knownWorkItems,
} from "./inputs";

const fact = (over: Partial<PullRequestFact>): PullRequestFact =>
  ({
    key: "r1/1",
    repoId: "R1",
    id: 1,
    title: "T",
    sourceBranch: "feat/a",
    targetBranch: "main",
    mine: true,
    status: "active",
    ...over,
  }) as PullRequestFact;

const answer = (over: Partial<PullRequestAnswer>): PullRequestAnswer =>
  ({
    pullRequestId: 5,
    repository: { id: "r1", name: "repo" },
    status: "active",
    title: "Review me",
    createdBy: { id: "other", displayName: "O" },
    sourceRefName: "refs/heads/feat/b",
    targetRefName: "refs/heads/main",
    reviewers: [{ id: "me", displayName: "Me", vote: 10 }],
    ...over,
  }) as PullRequestAnswer;

const known = <T>(value: T) => ({ status: "known" as const, value, asOf: "" });

describe("knownPullRequests", () => {
  it("merges own and linked PRs of the repository, once each, with target and mine", () => {
    const own = fact({});
    const result = knownPullRequests(
      known([own]),
      known({
        "r1/1": own,
        "r1/2": fact({ key: "r1/2", id: 2, mine: false, sourceBranch: "x" }),
        "r2/3": fact({ key: "r2/3", repoId: "r2", id: 3 }),
      }),
      "r1",
    );
    expect(result.map((p) => [p.id, p.mine, p.targetBranch])).toEqual([
      [1, true, "main"],
      [2, false, "main"],
    ]);
  });

  it("is empty while nothing is known", () => {
    expect(
      knownPullRequests({ status: "unknown" }, { status: "failed", reason: "network" }, "r1"),
    ).toEqual([]);
  });
});

describe("closedReviewedPullRequests", () => {
  it("maps closed reviewed PRs of the repository, branch names without refs/heads", () => {
    const result = closedReviewedPullRequests(
      known([answer({ status: "completed" }), answer({ pullRequestId: 6, status: "active" })]),
      "R1",
    );
    expect(result).toEqual([
      {
        id: 5,
        title: "Review me",
        sourceBranch: "feat/b",
        targetBranch: "main",
        status: "completed",
        mine: false,
      },
    ]);
  });
});

describe("activeReviewsOf", () => {
  it("lists the PRs of the repository where the user reviews, with the vote", () => {
    const list = known({
      prs: [
        answer({}),
        answer({ pullRequestId: 7, createdBy: { id: "me", displayName: "Me" } }),
        answer({ pullRequestId: 8, repository: { id: "r2", name: "x" } }),
        answer({ pullRequestId: 9, reviewers: [] }),
      ],
      complete: true,
    });
    expect(activeReviewsOf(list, "me", "r1")).toEqual([
      { id: 5, title: "Review me", sourceBranch: "feat/b", myVote: 10 },
    ]);
  });

  it("is undefined for an unknown or partial list", () => {
    expect(activeReviewsOf({ status: "unknown" }, "me", "r1")).toBeUndefined();
    expect(activeReviewsOf(known({ prs: [], complete: false }), "me", "r1")).toBeUndefined();
  });
});

describe("activeOwnPullRequestIds", () => {
  it("lists the active own PRs of the repository; undefined when unknown", () => {
    expect(
      activeOwnPullRequestIds(
        known([fact({}), fact({ id: 2, status: "completed" }), fact({ id: 3, repoId: "r2" })]),
        "r1",
      ),
    ).toEqual([1]);
    expect(activeOwnPullRequestIds({ status: "unknown" }, "r1")).toBeUndefined();
  });
});

describe("knownWorkItems", () => {
  it("lists cards and tasks with the branches of the repository; closed by category", () => {
    const card = {
      id: 10,
      title: "Card",
      state: "Active",
      category: "InProgress",
      branchRefs: [
        { repoId: "R1", branch: "feat/a" },
        { repoId: "r2", branch: "other" },
      ],
      rows: [
        {
          id: 11,
          title: "Task",
          state: "Closed",
          category: "Completed",
          branchRefs: [{ repoId: "r1", branch: "feat/a" }],
        },
        { id: 12, title: "Odd", state: "Weird", category: "Unknown" },
      ],
    } as unknown as WorkItemCard;
    expect(knownWorkItems([card], "r1")).toEqual([
      { id: 10, title: "Card", state: "Active", branchNames: ["feat/a"], closed: false },
      { id: 11, title: "Task", state: "Closed", branchNames: ["feat/a"], closed: true },
      { id: 12, title: "Odd", state: "Weird", branchNames: [], closed: false },
    ]);
  });
});
