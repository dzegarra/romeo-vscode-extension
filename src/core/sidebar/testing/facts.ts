// Hand-made facts for the sidebar's tests (010 T002).
//
// These are NOT answers of the Azure DevOps API. They are values in the shape of
// contracts/inputs.md, built by hand until the pull requests seeded on the test organization are
// recorded under test/fixtures/<project>/pullRequests/ (research R10). Tests that need a real
// answer use the recorded fixtures.

import { listOf } from "../../../../test/support/myWorkFixtures";
import type { ProjectSlug } from "../../../../test/fixtures";
import type { MyWorkList } from "../../myWork/model";
import {
  known,
  NO_BRANCH_FACTS,
  type BranchFacts,
  type PullRequestFact,
  type ReviewFact,
} from "../inputs";

export const AS_OF = "2026-11-15T09:00:00Z";

/** A published, active pull request of mine: CI succeeded, nothing blocks, no auto-complete. */
export function pullRequest(overrides: Partial<PullRequestFact> = {}): PullRequestFact {
  const repoId = overrides.repoId ?? "repo-1";
  const id = overrides.id ?? 1;
  return {
    key: `${repoId}/${id}`,
    repoId,
    repoName: "playground",
    id,
    title: `Pull request ${id}`,
    sourceBranch: `feature/${id}`,
    mine: true,
    author: "User 1",
    isDraft: false,
    status: "active",
    publishedAt: "2026-11-12T10:00:00Z",
    statusId: "ready",
    statusLabel: "Ready to complete",
    ci: "succeeded",
    changesRequested: false,
    conflicts: false,
    unresolvedComments: 0,
    nothingBlocks: true,
    autoComplete: false,
    approvals: "in",
    workItemIds: [],
    ...overrides,
  };
}

/** A pull request by someone else waiting for my review (required by default). */
export function review(overrides: Partial<ReviewFact> = {}): ReviewFact {
  const pr = overrides.pr ?? pullRequest({ mine: false, author: "User 2", id: 100 });
  return {
    pr,
    required: true,
    publishedAt: pr.publishedAt ?? "2026-11-12T10:00:00Z",
    order: 0,
    ...overrides,
  };
}

/** Branch facts with every source known and empty, over the given changes. */
export function branchFacts(overrides: Partial<BranchFacts> = {}): BranchFacts {
  return {
    ...NO_BRANCH_FACTS,
    exists: known({}, AS_OF),
    current: known(null, AS_OF),
    worktrees: known([], AS_OF),
    deletable: known([], AS_OF),
    ...overrides,
  };
}

/** 004's built list of a recorded project (test/fixtures), with its default team. */
export function builtList(slug: ProjectSlug, teams?: string[]): MyWorkList {
  return listOf(slug, teams);
}
