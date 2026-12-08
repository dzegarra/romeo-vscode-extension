// The inputs of the sidebar (010, contracts/inputs.md): what its pure modules consume from 004
// and the read parts of 007–009. Plain data only; no `vscode` or `azdo/` import.

import type { PersonKey } from "../avatars/descriptor";
import type { PrRuleResult } from "../rules/prWarnings";
/** Why a source could not be read. */
export type FailReason = "auth" | "throttled" | "network" | "server" | "forbidden";

/**
 * A source of facts, with what is known about it (constitution II): "unknown" means not read yet
 * or not applicable (no repository open); "failed" means the read was refused or broke.
 */
export type Known<T> =
  | { status: "known"; value: T; asOf: string }
  | { status: "unknown" }
  | { status: "failed"; reason: FailReason };

export const UNKNOWN: { status: "unknown" } = { status: "unknown" };

export const known = <T>(value: T, asOf: string): Known<T> => ({ status: "known", value, asOf });

/** The value of a known source, else undefined. */
export const valueOf = <T>(k: Known<T>): T | undefined =>
  k.status === "known" ? k.value : undefined;

export interface BranchRef {
  repoId: string;
  branch: string;
}

/** 007: branches of the listed items, this window's branch, other worktrees, deletable branches. */
export interface BranchFacts {
  /** Existence of linked branches, cached 10 min per repository (007/FR-002). Key `repoId/branch`. */
  exists: Known<Record<string, boolean>>;
  /** The branch checked out in this window, if a repository of the project is open. */
  current: Known<BranchRef | null>;
  /** Branches checked out in other worktrees of the open repository (research R5). */
  worktrees: Known<(BranchRef & { path: string })[]>;
  /** Completed PR, no active PR, not the default branch (007 story 4). */
  deletable: Known<BranchRef[]>;
}

export type CiStatus =
  | "none"
  | "queued"
  | "running"
  | "failed"
  | "partial"
  /** The last run passed, but it is out of date (the target moved): it must be queued again. */
  | "expired"
  | "succeeded"
  | "unknown";

/** A person who reviews a PR (API-PR-7's `reviewers`; a group is not one). */
export interface PullRequestReviewer {
  id: string;
  displayName: string;
  uniqueName?: string;
  /** The photo key (016): absent when the answer has none. */
  personKey?: PersonKey;
  /** 10 approved, 5 with suggestions, 0 none, -5 waiting for the author, -10 rejected. */
  vote: number;
  isRequired: boolean;
}

/** 008: one pull request, as its pure status module sees it. */
export interface PullRequestFact {
  /** `<repoId>/<id>`. */
  key: string;
  repoId: string;
  repoName: string;
  id: number;
  title: string;
  /** The source branch, without `refs/heads/` (`sourceRefName`, API-PR-7). */
  sourceBranch: string;
  /** The target branch without `refs/heads/` (`targetRefName`). */
  targetBranch?: string;
  /** Created by the signed-in user. */
  mine: boolean;
  /** Display name of the author, for "<author>'s move". */
  author?: string;
  /** The author's photo key (016): absent when the answer has none. */
  personKey?: PersonKey;
  /** The author's sign-in name (`createdBy.uniqueName`), when the answer has it. */
  authorUniqueName?: string;
  /** The people who review it (groups left out), as the list answered; absent: none known. */
  reviewers?: PullRequestReviewer[];
  isDraft: boolean;
  status: "active" | "completed" | "abandoned";
  /** When it was created (`creationDate`): the start of the phases of a completed PR (020 US5). */
  createdAt?: string;
  /** Drafts have none. */
  publishedAt?: string;
  closedAt?: string;
  /** 008's computed status id, also a filter value (story 4.4). */
  statusId: string;
  /** 008's status text ("Changes requested", a policy's name…). */
  statusLabel: string;
  ci: CiStatus;
  /** Votes of -5 or -10 still standing (API-PR-2). */
  changesRequested: boolean;
  conflicts: boolean;
  unresolvedComments: number;
  /** Blocking policies (API-PR-3) and votes all satisfied. */
  nothingBlocks: boolean;
  /** API-PR-6. */
  autoComplete: boolean;
  /** The required approvals are in (reviewers policy, else votes); absent: not known. */
  approvals?: "waiting" | "in" | "unknown";
  /** The head of the source branch the last merge used (`lastMergeSourceCommit`): 007 deletes a branch only while it is still here. */
  sourceCommit?: string;
  workItemIds: number[];
  /** 021 FR-006: the files of the last push ("N+" when `capped`); absent: not read or failed. */
  size?: { files: number; capped: boolean };
  /** 021 FR-007: the tests of the last finished CI run; absent: none, unknown or failed. */
  tests?: { passed: number; failed: number; total: number };
  /** 021 FR-007: line coverage of that run, 0 to 100; absent: none, unknown or failed. */
  coverage?: { pct: number };
  /** 021 FR-007: the step that broke a failed run and its error line; absent: none or unknown. */
  failure?: { text: string; tip: string };
  /** 020 FR-001: what is missing before the merge ("Answer User 2's feedback · Fix the build"); absent: none or unknown. */
  next?: string;
  /** 020 FR-007: notes of a PR I review (not mine), from the held evaluations and threads; absent: none or unknown. */
  review?: { approvalCompletes?: true; myComments?: { open: number; answered: boolean } };
  /** 025: the team rules and the branch policy say something of it: warnings on mine, a reviewer note on the others; absent: nothing or unread. */
  rules?: PrRuleResult;
}

export interface PullRequestFacts {
  /** The user's active PRs and those completed in 008's window (008/FR-001). */
  mine: Known<PullRequestFact[]>;
  /** PRs linked to listed work items, whoever made them (research R4, check V2). Key: `key`. */
  linked: Known<Record<string, PullRequestFact>>;
}

/** 009: a pull request waiting for the user's review. */
export interface ReviewFact {
  /** `mine` is false. */
  pr: PullRequestFact;
  required: boolean;
  /** From system threads (009/FR-002). */
  publishedAt: string;
  /** 009's urgency order; the queue keeps it (story 2.1). */
  order: number;
  /** My vote is -5 and the author pushed since (009 scenario 4). Absent: waiting, no vote yet. */
  updatedSinceVote?: true;
}

/** 009: a pull request I voted on, in the last 14 days (story 3). */
export interface ReviewedFact {
  pr: PullRequestFact;
  /** My vote (API-PR-2); never 0. */
  vote: number;
  /** When it was closed, else when it was created: how "recent" is judged and ordered. */
  at: string;
}

export interface ReviewFacts {
  waiting: Known<ReviewFact[]>;
  /** Absent: not read (story 3). */
  reviewed?: Known<ReviewedFact[]>;
}

/** Every fact source unknown: slice A, before 007–009 exist. */
export const NO_BRANCH_FACTS: BranchFacts = {
  exists: UNKNOWN,
  current: UNKNOWN,
  worktrees: UNKNOWN,
  deletable: UNKNOWN,
};
export const NO_PULL_REQUEST_FACTS: PullRequestFacts = { mine: UNKNOWN, linked: UNKNOWN };
export const NO_REVIEW_FACTS: ReviewFacts = { waiting: UNKNOWN };
