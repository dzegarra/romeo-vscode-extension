import { branchKey } from "../branches/key";
import type { BugPlacement } from "../process/model";
import type { BranchFacts, BranchRef, PullRequestFacts } from "../sidebar/inputs";
import { menuStateKey, type MenuFlags, type MenuLevel, type MenuTarget } from "./target";

// The flags each target needs for the `when` clauses of the catalogue (017 FR-003), from facts the
// view models already hold (007's branch facts, 008's pull requests, the team's backlog, the
// timeline's items): no request, so a menu costs none (FR-015, SC-004). Pure, plain data.
// A fact that is unknown gives no flag, so its entry is hidden, never disabled (constitution II).

export interface MenuEnvironment {
  /** The open project; unknown: no work item is "of the open project". */
  project?: string;
  /** The repository open in this window (its id); none or unknown: no branch entry. */
  openRepoId?: string;
  /** Its default branch, without `refs/heads/` (API-GIT-1); unknown: no Rebase. */
  defaultBranch?: string;
  /** 007: existence, checked out, worktrees, deletable. */
  branches: BranchFacts;
  /** 008: the pull requests, to know whether a branch has an active one. */
  pullRequests: PullRequestFacts;
}

export interface WorkItemMenuInput {
  id: number;
  /** From `menuLevelOf`; `other` when the team or the type is not known. */
  level: MenuLevel;
  /** The item's project; unknown: only Open and Copy. */
  project?: string;
  /** The state list of the item's type was read (Change state…). */
  stateListKnown?: boolean;
  /** Where the team shows bugs; unknown: a bug has the task's menu. */
  bugPlacement?: BugPlacement;
  /** The team's backlog has a task level (Add task…). */
  hasTaskLevel?: boolean;
  /** In a Completed or Removed state; unknown: undefined. */
  closed?: boolean;
  /** Its main branch; null: it has none; undefined: not known. */
  branch?: BranchRef | null;
  /** A task has its own rule for Create branch (old `canCreateBranchForTask`). */
  canCreateBranch?: boolean;
  /** On the timeline's data (a task: its parent). */
  onTimeline?: boolean;
  /** A broken team rule of the item has a fix (025). */
  hasFix?: boolean;
  /** The item has an active team rule alert to snooze (054). */
  canSnooze?: boolean;
  /** The item has a snoozed team rule alert to unsnooze (054). */
  hasSnoozed?: boolean;
  /** A fill entry applies to the item (029). */
  hasFill?: boolean;
}

export interface PullRequestMenuInput {
  /** `<repoId>/<id>`. */
  key: string;
  id: number;
  /** Its source branch. */
  branch?: BranchRef;
  workItems: number[];
  /** What the card says about it (008 FR-004, 009). */
  state: {
    open?: boolean;
    draft?: boolean;
    mine?: boolean;
    ready?: boolean;
    auto?: boolean;
    ciFailed?: boolean;
    review?: boolean;
    /** A behind note stands (020). */
    behind?: boolean;
    /** A retarget note stands (020). */
    retarget?: boolean;
  };
  /** One of its work items is on the timeline. */
  onTimeline?: boolean;
  /** A run is held for it (the CI already read): Open last CI run. */
  hasRun?: boolean;
  /** 052: the card holds events to dismiss. */
  hasEvents?: boolean;
  /** 054: a team rule warning or reviewer note line to snooze. */
  canSnooze?: boolean;
  /** 054: a snoozed team rule warning or note line (Unsnooze…). */
  hasSnoozed?: boolean;
}

export interface MenuFlagsInput {
  workItems?: readonly WorkItemMenuInput[];
  pullRequests?: readonly PullRequestMenuInput[];
  /** Branches drawn on their own (a branch row). */
  branches?: readonly BranchRef[];
}

const known = <T>(k: { status: string; value?: T }): T | undefined =>
  k.status === "known" ? k.value : undefined;

const same = (a: BranchRef, b: BranchRef): boolean =>
  branchKey(a.repoId, a.branch) === branchKey(b.repoId, b.branch);

/** The flags that only true values keep: an absent flag is false. */
function only(flags: MenuFlags): MenuFlags {
  return Object.fromEntries(
    Object.entries(flags).filter(([, v]) => v === true || typeof v === "string"),
  ) as MenuFlags;
}

/**
 * Checkout needs a branch that exists, is not checked out here and has no worktree (git would not
 * allow a second one); Open in worktree, one that could be checked out or has a worktree (026); Pull needs it checked out in this window; Rebase also the default branch,
 * and another branch; Create pull request, an existing branch without an active PR; Delete branch
 * follows 007. All need the repository open here.
 */
export function branchMenuFlags(branch: BranchRef | undefined, env: MenuEnvironment): MenuFlags {
  if (!branch || env.openRepoId?.toLowerCase() !== branch.repoId.toLowerCase()) return {};
  const key = branchKey(branch.repoId, branch.branch);
  const { branches, pullRequests } = env;
  const exists = known<Record<string, boolean>>(branches.exists)?.[key] === true;
  const current = branches.current.status === "known" ? branches.current : undefined;
  const isCurrent = current?.value != null && same(current.value, branch);
  const worktrees = known<(BranchRef & { path: string })[]>(branches.worktrees);
  const mine = known(pullRequests.mine);
  const linked = known(pullRequests.linked);
  const hasActivePr =
    mine === undefined || linked === undefined
      ? undefined
      : [...mine, ...Object.values(linked)].some(
          (p) =>
            p.status === "active" &&
            p.sourceBranch === branch.branch &&
            p.repoId.toLowerCase() === branch.repoId.toLowerCase(),
        );
  const isDefault = env.defaultBranch !== undefined && branch.branch === env.defaultBranch;
  const hasWorktree = !isCurrent && worktrees?.some((w) => same(w, branch)) === true;
  const canCheckout =
    exists && current !== undefined && !isCurrent && worktrees !== undefined && !hasWorktree;
  return only({
    isCurrent,
    canCheckout,
    // 026: Open in worktree makes the worktree or opens the one there is; Remove needs one.
    canOpenWorktree: canCheckout || hasWorktree,
    hasWorktree,
    canRemoveWorktree: hasWorktree,
    canRebase: isCurrent && env.defaultBranch !== undefined && !isDefault,
    canLinkBranch: exists || isCurrent,
    canCreatePullRequest: (exists || isCurrent) && hasActivePr === false && !isDefault,
    canDeleteBranch: known<BranchRef[]>(branches.deletable)?.some((b) => same(b, branch)) === true,
    ...(env.defaultBranch !== undefined ? { defaultBranch: env.defaultBranch } : {}),
  });
}

/** A requirement, or a bug where the team shows bugs with the requirements (FR-008, FR-010). */
const requirementLike = (input: WorkItemMenuInput): boolean =>
  input.level === "requirement" || (input.level === "bug" && input.bugPlacement === "requirements");

export function workItemMenuFlags(input: WorkItemMenuInput, env: MenuEnvironment): MenuFlags {
  if (
    input.project === undefined ||
    env.project === undefined ||
    input.project.toLowerCase() !== env.project.toLowerCase()
  )
    return {};
  const branch = branchMenuFlags(input.branch ?? undefined, env);
  const open = input.closed === false;
  return only({
    ...branch,
    sameProject: true,
    hasStateList: input.stateListKnown === true,
    canAddTask: requirementLike(input) && input.hasTaskLevel === true,
    canHaveDependencies: requirementLike(input),
    onTimeline: input.onTimeline === true,
    hasFix: input.hasFix === true,
    canSnooze: input.canSnooze === true,
    hasSnoozed: input.hasSnoozed === true,
    hasFill: input.hasFill === true,
    canCreateBranch:
      env.openRepoId !== undefined &&
      input.branch === null &&
      open &&
      input.canCreateBranch !== false,
    canCreatePullRequest: branch.canCreatePullRequest === true && input.closed !== true,
  });
}

export function pullRequestMenuFlags(input: PullRequestMenuInput, env: MenuEnvironment): MenuFlags {
  const { state } = input;
  const branch = branchMenuFlags(input.branch, env);
  return only({
    prOpen: state.open,
    prDraft: state.draft,
    prMine: state.mine,
    prReady: state.ready,
    prAuto: state.auto,
    prCiFailed: state.ciFailed,
    prReview: state.review,
    canRestartMerge: state.behind,
    canRetarget: state.retarget,
    onTimeline: input.onTimeline,
    hasRun: input.hasRun,
    hasEvents: input.hasEvents,
    canSnooze: input.canSnooze,
    hasSnoozed: input.hasSnoozed,
    isCurrent: branch.isCurrent,
    canCheckout: branch.canCheckout,
    canOpenWorktree: branch.canOpenWorktree,
    hasWorktree: branch.hasWorktree,
    canRemoveWorktree: branch.canRemoveWorktree,
    canRebase: branch.canRebase,
    // The PR exists (no Create), the branch stays until it is completed (no Delete); linking is
    // for my own PRs.
    canLinkBranch: branch.canLinkBranch === true && state.mine === true,
    ...(branch.defaultBranch !== undefined ? { defaultBranch: branch.defaultBranch } : {}),
  });
}

/** The key of a target in `menuFlags`: `workItem:24`, `pullRequest:<repoId>/57`, `branch:<repoId>/<name>`. */
export function stateKeyOf(target: MenuTarget): string {
  switch (target.kind) {
    case "workItem":
      return menuStateKey("workItem", target.id);
    case "pullRequest":
      return menuStateKey("pullRequest", target.key);
    case "branch":
      return menuStateKey("branch", branchKey(target.repoId, target.name));
  }
}

/** The flags of every target a view draws, keyed for the page; a target with none is left out. */
export function buildMenuFlags(
  input: MenuFlagsInput,
  env: MenuEnvironment,
): Record<string, MenuFlags> {
  const out: Record<string, MenuFlags> = {};
  const put = (key: string, flags: MenuFlags) => {
    if (Object.keys(flags).length > 0) out[key] ??= flags;
  };
  for (const w of input.workItems ?? []) {
    const flags = workItemMenuFlags(w, env);
    // The level rides along only with flags: with none the menu is Open and Copy for any level.
    put(
      menuStateKey("workItem", w.id),
      Object.keys(flags).length > 0 && w.level !== "other" ? { ...flags, level: w.level } : flags,
    );
  }
  // The first source of a pull request wins (the caller orders them).
  for (const p of input.pullRequests ?? [])
    put(menuStateKey("pullRequest", p.key), pullRequestMenuFlags(p, env));
  for (const b of input.branches ?? [])
    put(menuStateKey("branch", branchKey(b.repoId, b.branch)), branchMenuFlags(b, env));
  return out;
}
