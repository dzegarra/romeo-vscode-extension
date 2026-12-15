import * as vscode from "vscode";
import { named } from "../azdo/feature";
import {
  cancelAutoComplete,
  completePullRequest,
  createPullRequest,
  publishPullRequest,
  restartMerge,
  retarget,
  setAutoComplete,
  pullRequestWorkItemIds,
  policyEvaluations,
  pullRequestById,
} from "../azdo/endpoints/pullRequests";
import { buildLogLineCount, buildLogLines, buildTimeline } from "../azdo/endpoints/builds";
import {
  policyConfigurations,
  refHead,
  commitsNotInTarget,
  refs as gitRefs,
  repositories,
} from "../azdo/endpoints/git";
import type { Gateway } from "../azdo/gateway";
import type { BranchStore } from "../store/branchStore";
import type { ConnectionStore } from "../store/connectionStore";
import type { MyWorkStore } from "../store/myWorkStore";
import type { PullRequestStore } from "../store/pullRequestStore";
import { allCards } from "../store/sidebarFacts";
import type { SidebarStore } from "../store/sidebarStore";
import { menuTargetKey } from "../core/menu/target";
import { openPushRepo } from "../vscode/branchUi";
import { CI_SCHEME, CiLogProvider } from "../vscode/ciLogProvider";
import type { GitState } from "../vscode/gitState";
import {
  cancelAutoComplete as cancelAutoCompleteFlow,
  completePullRequest as completeFlow,
  createPullRequest as createFlow,
  publishPullRequest as publishFlow,
  restartPullRequestMerge as restartMergeFlow,
  retargetPullRequest as retargetFlow,
  showCiFailure,
  type PrWriteEvent,
  type PullRequestDeps,
} from "../vscode/pullRequestActions";
import { pullRequestUi } from "../vscode/pullRequestUi";
import {
  addNamingListValue,
  branchNameTemplate,
  createAsDraft,
  describeCommits,
  namingLists,
  namingValueMaps,
  pullRequestTitlePattern,
  pullRequestTitleTemplate,
} from "../vscode/settings";

// 008's write slice: `romeo-azdo.createPullRequest`, `romeo-azdo.publishPullRequest`,
// `romeo-azdo.completePullRequest`, `romeo-azdo.autoCompletePullRequest`, `romeo-azdo.cancelAutoComplete` and
// `romeo-azdo.showCiFailure` (the right-click menu of a pull request card and the palette). The flows
// are in vscode/pullRequestActions.ts. The ports are returned: 012's details panel runs the same flows.

const enc = encodeURIComponent;

/** The page of a run in the browser (API-BLD-7): also the menu's Open last CI run. */
export function buildUrl(c: { org: string; project: string }, buildId: number): string {
  return `https://dev.azure.com/${enc(c.org)}/${enc(c.project)}/_build/results?buildId=${buildId}`;
}

export function registerPullRequestCommands(
  context: vscode.ExtensionContext,
  d: {
    gateway: Gateway;
    connection: Pick<ConnectionStore, "ready">;
    myWork: Pick<MyWorkStore, "state">;
    sidebar: Pick<SidebarStore, "inputs">;
    pullRequests: Pick<PullRequestStore, "invalidate" | "behindOf" | "targetExists">;
    /** The default branch of a repository (API-GIT-1), short name; unknown: undefined. */
    defaultBranch: (repoId: string) => string | undefined;
    /** Where a card shows the busy, done, refused and failed of Restart merge and Retarget. */
    outcome: (event: PrWriteEvent) => void;
    branches: Pick<BranchStore, "forgetRepository">;
    gitState: Pick<GitState, "state">;
    refreshFacts: () => Promise<void>;
  },
): PullRequestDeps {
  const ci = new CiLogProvider();
  const g = d.gateway;
  const deps: PullRequestDeps = {
    context: () => {
      const ready = d.connection.ready;
      const list = d.myWork.state;
      if (!ready || list.kind !== "ready") return undefined;
      const { org, project, projectId } = ready.connection;
      const seen = new Set<number>();
      const cards = allCards(list.data.list).filter((c) => !seen.has(c.id) && seen.add(c.id));
      const git = d.gitState.state;
      return {
        org,
        project,
        projectId,
        meId: ready.me.id,
        cards,
        mine: d.sidebar.inputs.pullRequests.mine,
        notes: {
          behindOf: (key) => d.pullRequests.behindOf(key),
          targetExists: (key) => d.pullRequests.targetExists(key),
          defaultBranch: d.defaultBranch,
        },
        ...(git.kind === "repository" && git.remote ? { windowRepo: git.remote } : {}),
        ...(git.kind === "repository" && git.branch ? { currentBranch: git.branch } : {}),
      };
    },
    createAsDraft,
    describeCommits: () => describeCommits(),
    api: named("pull requests", {
      repositories: (org, project) => repositories(g, org, project),
      refs: (org, repoId) => gitRefs(g, org, repoId),
      refHead: (org, repoId, branch) => refHead(g, org, repoId, branch),
      policies: (org, project) => policyConfigurations(g, org, project),
      pullRequest: (org, id) => pullRequestById(g, org, id),
      workItemIds: (org, repoId, id) => pullRequestWorkItemIds(g, org, repoId, id),
      evaluations: (org, project, projectId, id) =>
        policyEvaluations(g, org, project, projectId, id),
      commitComments: (org, repoId, target, source) =>
        commitsNotInTarget(g, org, repoId, target, source),
      create: (org, repoId, body) => createPullRequest(g, org, repoId, body),
      publish: (org, repoId, id) => publishPullRequest(g, org, repoId, id),
      complete: (org, repoId, id, seen, options) =>
        completePullRequest(g, org, repoId, id, seen, options),
      setAutoComplete: (org, repoId, id, meId, options) =>
        setAutoComplete(g, org, repoId, id, meId, options),
      cancelAutoComplete: (org, repoId, id) => cancelAutoComplete(g, org, repoId, id),
      restartMerge: (org, repoId, id) => restartMerge(g, org, repoId, id),
      retarget: (org, repoId, id, target) => retarget(g, org, repoId, id, target),
      timeline: (org, project, buildId) => buildTimeline(g, org, project, buildId),
      logLineCount: (org, project, buildId, logId) =>
        buildLogLineCount(g, org, project, buildId, logId),
      logLines: (org, project, buildId, logId, start, end) =>
        buildLogLines(g, org, project, buildId, logId, start, end),
    }),
    ui: pullRequestUi(ci),
    naming: {
      titleTemplate: pullRequestTitleTemplate,
      branchTemplate: branchNameTemplate,
      lists: namingLists,
      valueMaps: namingValueMaps,
      addListValue: addNamingListValue,
      pattern: pullRequestTitlePattern,
    },
    local: openPushRepo,
    // The closed PRs and the branches of the repository are read again, then the sidebar refreshes.
    changed: (repoIds) => {
      d.pullRequests.invalidate();
      for (const id of repoIds) d.branches.forgetRepository(id);
      void d.refreshFacts();
    },
    pullRequestUrl: (c, repoName, id) =>
      `https://dev.azure.com/${enc(c.org)}/${enc(c.project)}/_git/${enc(repoName)}/pullrequest/${id}`,
    buildUrl,
    outcome: d.outcome,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
  context.subscriptions.push(
    ci,
    vscode.workspace.registerTextDocumentContentProvider(CI_SCHEME, ci),
    vscode.commands.registerCommand("romeo-azdo.createPullRequest", () => createFlow(deps)),
    vscode.commands.registerCommand("romeo-azdo.publishPullRequest", (arg?: unknown) =>
      publishFlow(deps, menuTargetKey(arg)),
    ),
    vscode.commands.registerCommand(
      "romeo-azdo.completePullRequest",
      (arg?: unknown, seen?: unknown) =>
        completeFlow(deps, menuTargetKey(arg), false, typeof seen === "string" ? seen : undefined),
    ),
    vscode.commands.registerCommand("romeo-azdo.autoCompletePullRequest", (arg?: unknown) =>
      completeFlow(deps, menuTargetKey(arg), true),
    ),
    vscode.commands.registerCommand("romeo-azdo.cancelAutoComplete", (arg?: unknown) =>
      cancelAutoCompleteFlow(deps, menuTargetKey(arg)),
    ),
    vscode.commands.registerCommand("romeo-azdo.restartPullRequestMerge", (arg?: unknown) =>
      restartMergeFlow(deps, menuTargetKey(arg)),
    ),
    vscode.commands.registerCommand("romeo-azdo.retargetPullRequest", (arg?: unknown) =>
      retargetFlow(deps, menuTargetKey(arg)),
    ),
    vscode.commands.registerCommand("romeo-azdo.showCiFailure", (arg?: unknown) =>
      showCiFailure(deps, menuTargetKey(arg)),
    ),
  );
  return deps;
}
