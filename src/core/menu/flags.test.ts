import { describe, expect, it } from "vitest";
import { known, NO_BRANCH_FACTS, NO_PULL_REQUEST_FACTS, UNKNOWN } from "../sidebar/inputs";
import type { BranchFacts, PullRequestFact } from "../sidebar/inputs";
import {
  branchMenuFlags,
  buildMenuFlags,
  pullRequestMenuFlags,
  stateKeyOf,
  workItemMenuFlags,
  type MenuEnvironment,
  type WorkItemMenuInput,
} from "./flags";

const NOW = "2026-01-01T00:00:00Z";
const REPO = "Repo-1";
const ref = (branch: string) => ({ repoId: REPO, branch });

const branches = (over: Partial<BranchFacts> = {}): BranchFacts => ({
  exists: known(
    { [`repo-1/feature/24-x`]: true, "repo-1/feature/9-y": true, "repo-1/main": true },
    NOW,
  ),
  current: known(ref("feature/24-x"), NOW),
  worktrees: known([], NOW),
  deletable: known([], NOW),
  ...over,
});

const env = (over: Partial<MenuEnvironment> = {}): MenuEnvironment => ({
  project: "project-1",
  openRepoId: "repo-1",
  defaultBranch: "main",
  branches: branches(),
  pullRequests: { mine: known([], NOW), linked: known({}, NOW) },
  ...over,
});

const item = (over: Partial<WorkItemMenuInput> = {}): WorkItemMenuInput => ({
  id: 24,
  level: "requirement",
  project: "project-1",
  stateListKnown: true,
  bugPlacement: "requirements",
  hasTaskLevel: true,
  closed: false,
  branch: ref("feature/24-x"),
  onTimeline: true,
  ...over,
});

describe("workItemMenuFlags hasFill (029)", () => {
  it("is set only when a fill entry applies", () => {
    expect(workItemMenuFlags(item({ hasFill: true }), env())).toMatchObject({ hasFill: true });
    expect(workItemMenuFlags(item(), env()).hasFill).toBeUndefined();
  });
});

describe("workItemMenuFlags", () => {
  it("a requirement with its branch checked out here", () => {
    expect(workItemMenuFlags(item(), env())).toEqual({
      sameProject: true,
      hasStateList: true,
      canAddTask: true,
      canHaveDependencies: true,
      onTimeline: true,
      isCurrent: true,
      canRebase: true,
      canLinkBranch: true,
      canCreatePullRequest: true,
      defaultBranch: "main",
    });
  });

  it("an item of another project, or of an unknown one, has no flag at all", () => {
    expect(workItemMenuFlags(item({ project: "project-2" }), env())).toEqual({});
    expect(workItemMenuFlags(item({ project: undefined }), env())).toEqual({});
    expect(workItemMenuFlags(item(), env({ project: undefined }))).toEqual({});
  });

  it("a task: no Add task, no dependencies; Create branch when it has none and is open", () => {
    const flags = workItemMenuFlags(item({ level: "task", branch: null }), env());
    expect(flags).toMatchObject({ sameProject: true, hasStateList: true, canCreateBranch: true });
    expect(flags.canAddTask).toBeUndefined();
    expect(flags.canHaveDependencies).toBeUndefined();
  });

  it("a bug follows where the team shows bugs (FR-008)", () => {
    const bug = (bugPlacement: "requirements" | "tasks" | "off" | undefined) =>
      workItemMenuFlags(item({ level: "bug", bugPlacement }), env());
    expect(bug("requirements")).toMatchObject({ canAddTask: true, canHaveDependencies: true });
    for (const placement of ["tasks", "off", undefined] as const) {
      expect(bug(placement).canAddTask).toBeUndefined();
      expect(bug(placement).canHaveDependencies).toBeUndefined();
    }
  });

  it("an unknown level, state list, task level or timeline gives no flag (constitution II)", () => {
    const flags = workItemMenuFlags(
      item({
        level: "other",
        stateListKnown: false,
        hasTaskLevel: false,
        onTimeline: undefined,
        branch: undefined,
      }),
      env(),
    );
    expect(flags).toEqual({ sameProject: true });
    expect(workItemMenuFlags(item({ hasTaskLevel: false }), env()).canAddTask).toBeUndefined();
  });

  it("no Create branch for a closed or unknown-state item, one with a branch, or without a repository", () => {
    const create = (input: Partial<WorkItemMenuInput>, e = env()) =>
      workItemMenuFlags(item({ branch: null, ...input }), e).canCreateBranch;
    expect(create({})).toBe(true);
    expect(create({ closed: true })).toBeUndefined();
    expect(create({ closed: undefined })).toBeUndefined();
    expect(create({ branch: ref("feature/24-x") })).toBeUndefined();
    expect(create({}, env({ openRepoId: undefined }))).toBeUndefined();
    expect(create({ canCreateBranch: false })).toBeUndefined();
  });

  it("a branch of another repository than the open one gives no branch flag", () => {
    const flags = workItemMenuFlags(
      item({ branch: { repoId: "other-repo", branch: "feature/24-x" } }),
      env(),
    );
    expect(flags).toEqual({
      sameProject: true,
      hasStateList: true,
      canAddTask: true,
      canHaveDependencies: true,
      onTimeline: true,
    });
  });
});

describe("branch flags", () => {
  it("not checked out: Checkout, Link, Delete when its PR was completed", () => {
    const flags = branchMenuFlags(
      ref("feature/9-y"),
      env({ branches: branches({ deletable: known([ref("feature/9-y")], NOW) }) }),
    );
    expect(flags).toEqual({
      canCheckout: true,
      canOpenWorktree: true,
      canLinkBranch: true,
      canDeleteBranch: true,
      canCreatePullRequest: true,
      defaultBranch: "main",
    });
  });

  it("an active PR on the branch takes Create pull request away", () => {
    const active = {
      sourceBranch: "feature/9-y",
      repoId: "repo-1",
      status: "active",
    } as PullRequestFact;
    const flags = branchMenuFlags(
      ref("feature/9-y"),
      env({ pullRequests: { mine: known([active], NOW), linked: known({}, NOW) } }),
    );
    expect(flags.canCreatePullRequest).toBeUndefined();
    expect(flags.canCheckout).toBe(true);
  });

  it("a branch with a worktree: Open worktree and Remove worktree, no Checkout (026)", () => {
    const wt = branches({ worktrees: known([{ ...ref("feature/9-y"), path: "/w" }], NOW) });
    const flags = branchMenuFlags(ref("feature/9-y"), env({ branches: wt }));
    expect(flags).toMatchObject({
      canOpenWorktree: true,
      hasWorktree: true,
      canRemoveWorktree: true,
    });
    expect(flags.canCheckout).toBeUndefined();
    const none = branchMenuFlags(ref("feature/9-y"), env());
    expect(none).toMatchObject({ canOpenWorktree: true });
    expect(none.hasWorktree).toBeUndefined();
    expect(none.canRemoveWorktree).toBeUndefined();
  });

  it("unknown worktrees: no Open worktree, no Remove worktree (constitution II)", () => {
    const flags = branchMenuFlags(
      ref("feature/9-y"),
      env({ branches: branches({ worktrees: { status: "unknown" } }) }),
    );
    expect(flags.canOpenWorktree).toBeUndefined();
    expect(flags.hasWorktree).toBeUndefined();
  });

  it("the branch checked out here has no worktree flags", () => {
    const flags = branchMenuFlags(
      ref("main"),
      env({
        branches: branches({
          current: known(ref("main"), NOW),
          worktrees: known([{ ...ref("main"), path: "/w" }], NOW),
        }),
      }),
    );
    expect(flags.hasWorktree).toBeUndefined();
    expect(flags.canOpenWorktree).toBeUndefined();
  });

  it("a branch in another worktree cannot be checked out", () => {
    const flags = branchMenuFlags(
      ref("feature/9-y"),
      env({
        branches: branches({ worktrees: known([{ ...ref("feature/9-y"), path: "/w" }], NOW) }),
      }),
    );
    expect(flags.canCheckout).toBeUndefined();
  });

  it("the default branch has no Rebase and no Create pull request", () => {
    const flags = branchMenuFlags(
      ref("main"),
      env({ branches: branches({ current: known(ref("main"), NOW) }) }),
    );
    expect(flags).toMatchObject({ isCurrent: true });
    expect(flags.canRebase).toBeUndefined();
    expect(flags.canCreatePullRequest).toBeUndefined();
  });

  it("an unknown default branch: no Rebase and no name", () => {
    const flags = branchMenuFlags(ref("feature/24-x"), env({ defaultBranch: undefined }));
    expect(flags.isCurrent).toBe(true);
    expect(flags.canRebase).toBeUndefined();
    expect(flags.defaultBranch).toBeUndefined();
  });

  it("unknown facts give no flag, and no open repository gives none at all", () => {
    expect(
      branchMenuFlags(
        ref("feature/9-y"),
        env({ branches: NO_BRANCH_FACTS, pullRequests: NO_PULL_REQUEST_FACTS }),
      ),
    ).toEqual({ defaultBranch: "main" });
    expect(branchMenuFlags(ref("feature/24-x"), env({ openRepoId: undefined }))).toEqual({});
    expect(
      branchMenuFlags(
        ref("feature/9-y"),
        env({ branches: branches({ exists: UNKNOWN }), pullRequests: NO_PULL_REQUEST_FACTS }),
      ),
    ).toEqual({ defaultBranch: "main" });
  });
});

describe("pullRequestMenuFlags", () => {
  const pr = { key: "repo-1/57", id: 57, branch: ref("feature/24-x"), workItems: [24] };

  it("carries the card's state, the timeline and the run slot", () => {
    const flags = pullRequestMenuFlags(
      {
        ...pr,
        state: { open: true, mine: true, ready: true, ciFailed: true },
        onTimeline: true,
        hasRun: true,
      },
      env(),
    );
    expect(flags).toMatchObject({
      prOpen: true,
      prMine: true,
      prReady: true,
      prCiFailed: true,
      onTimeline: true,
      hasRun: true,
      isCurrent: true,
      canRebase: true,
      canLinkBranch: true,
    });
    expect(flags.prDraft).toBeUndefined();
    expect(flags.canDeleteBranch).toBeUndefined();
    expect(flags.canCreatePullRequest).toBeUndefined();
  });

  it("links the branch of my PR only; a PR I review can be checked out", () => {
    const flags = pullRequestMenuFlags(
      { ...pr, branch: ref("feature/9-y"), state: { open: true, review: true } },
      env(),
    );
    expect(flags.canLinkBranch).toBeUndefined();
    expect(flags).toMatchObject({ prReview: true, canCheckout: true });
  });

  it("Check out needs the source branch known to exist; not the current branch, not a worktree", () => {
    const state = { open: true, review: true };
    const other = { ...pr, branch: ref("feature/9-y"), state };
    expect(pullRequestMenuFlags(other, env()).canCheckout).toBe(true);
    const unknown = branches({ exists: known({}, NOW) });
    expect(pullRequestMenuFlags(other, env({ branches: unknown })).canCheckout).toBeUndefined();
    expect(pullRequestMenuFlags({ ...pr, state }, env()).canCheckout).toBeUndefined();
    const wt = branches({ worktrees: known([{ ...ref("feature/9-y"), path: "/w" }], NOW) });
    expect(pullRequestMenuFlags(other, env({ branches: wt })).canCheckout).toBeUndefined();
  });

  it("has no run flag unless it is given", () => {
    expect(pullRequestMenuFlags({ ...pr, state: {} }, env()).hasRun).toBeUndefined();
  });
});

describe("buildMenuFlags", () => {
  it("keys the flags of every target by kind and id, and leaves empty ones out", () => {
    const flags = buildMenuFlags(
      {
        workItems: [item(), item({ id: 1, project: "project-2" })],
        pullRequests: [{ key: "repo-1/57", id: 57, workItems: [24], state: { open: true } }],
        branches: [ref("feature/9-y")],
      },
      env(),
    );
    expect(Object.keys(flags).sort()).toEqual([
      "branch:repo-1/feature/9-y",
      "pullRequest:repo-1/57",
      "workItem:24",
    ]);
    expect(stateKeyOf({ kind: "workItem", id: 24, level: "task", typeName: "" })).toBe(
      "workItem:24",
    );
    expect(stateKeyOf({ kind: "pullRequest", key: "repo-1/57", id: 57, workItems: [] })).toBe(
      "pullRequest:repo-1/57",
    );
    expect(stateKeyOf({ kind: "branch", repoId: "Repo-1", name: "feature/9-y" })).toBe(
      "branch:repo-1/feature/9-y",
    );
  });
});
