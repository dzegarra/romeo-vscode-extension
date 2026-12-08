import * as vscode from "vscode";
import { named } from "../azdo/feature";
import {
  createRef,
  deleteRef,
  refHead,
  refs as gitRefs,
  repositories,
} from "../azdo/endpoints/git";
import { addArtifactLink } from "../azdo/endpoints/wit";
import type { Gateway } from "../azdo/gateway";
import type { BranchStore } from "../store/branchStore";
import type { ConnectionStore } from "../store/connectionStore";
import type { MyWorkStore } from "../store/myWorkStore";
import { allCards } from "../store/sidebarFacts";
import type { SidebarStore } from "../store/sidebarStore";
import { menuTargetId } from "../core/menu/target";
import { createBranch, deleteBranches, type BranchDeps } from "../vscode/branchActions";
import { branchUi, openLocalRepo } from "../vscode/branchUi";
import type { GitState } from "../vscode/gitState";
import {
  addNamingListValue,
  branchNamePattern,
  branchNameTemplate,
  branchTypeNames,
  checkoutMode,
  namingLists,
  namingValueMaps,
} from "../vscode/settings";
import { openWorktreeOf } from "./worktrees";

// 007's write slice: `romeo-azdo.createBranch` (the card's right-click menu, the palette) and
// `romeo-azdo.deleteBranches` (the palette, the clean row of the Now tab). The flows are in
// vscode/branchActions.ts.

export interface BranchCommandDeps {
  gateway: Gateway;
  connection: Pick<ConnectionStore, "ready">;
  myWork: Pick<MyWorkStore, "state">;
  sidebar: Pick<SidebarStore, "inputs">;
  branches: Pick<BranchStore, "facts" | "forgetRepository">;
  gitState: Pick<GitState, "state">;
  refreshFacts: () => Promise<void>;
}

/** The ports of 007's flows; 009's Review reuses its checkout. */
export function branchDeps(d: BranchCommandDeps): BranchDeps {
  return {
    context: () => {
      const ready = d.connection.ready;
      const list = d.myWork.state;
      if (!ready || list.kind !== "ready") return undefined;
      const { org, project, projectId } = ready.connection;
      const seen = new Set<number>();
      const cards = allCards(list.data.list).filter((c) => !seen.has(c.id) && seen.add(c.id));
      const git = d.gitState.state;
      const mine = d.sidebar.inputs.pullRequests.mine;
      return {
        org,
        project,
        projectId,
        userName: ready.me.displayName,
        cards,
        deletable: d.branches.facts.deletable,
        pullRequests: mine,
        ...(git.kind === "repository" && git.remote ? { windowRepo: git.remote } : {}),
      };
    },
    template: branchNameTemplate,
    naming: {
      lists: namingLists,
      valueMaps: namingValueMaps,
      addListValue: addNamingListValue,
      typeNames: branchTypeNames,
      pattern: branchNamePattern,
    },
    api: named("branches", {
      repositories: (org, project) => repositories(d.gateway, org, project),
      refs: (org, repoId) => gitRefs(d.gateway, org, repoId),
      refHead: (org, repoId, branch) => refHead(d.gateway, org, repoId, branch),
      createRef: (org, repoId, branch, commitId) =>
        createRef(d.gateway, org, repoId, branch, commitId),
      deleteRef: (org, repoId, branch, head) => deleteRef(d.gateway, org, repoId, branch, head),
      addArtifactLink: (org, project, id, url, name) =>
        addArtifactLink(d.gateway, org, project, id, url, name),
    }),
    ui: branchUi,
    local: openLocalRepo,
    checkoutMode,
    openWorktree: openWorktreeOf,
    // The caches of the repository go, then the sidebar reads the facts again.
    changed: (repoIds) => {
      for (const id of repoIds) d.branches.forgetRepository(id);
      void d.refreshFacts();
    },
  };
}

export function registerBranchCommands(
  context: vscode.ExtensionContext,
  d: BranchCommandDeps,
): BranchDeps {
  const deps = branchDeps(d);
  context.subscriptions.push(
    vscode.commands.registerCommand("romeo-azdo.createBranch", (arg?: unknown) =>
      createBranch(deps, menuTargetId(arg)),
    ),
    vscode.commands.registerCommand("romeo-azdo.deleteBranches", () => deleteBranches(deps)),
  );
  return deps;
}
