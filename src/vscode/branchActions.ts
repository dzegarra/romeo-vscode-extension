import { withFeature } from "../azdo/feature";
import type { GitRef, GitRepository } from "../core/answers";
import { headsName } from "../core/branches/key";
import { branchLinkUrl } from "../core/branches/linkUrl";
import { DEFAULT_NAME_TEMPLATE, branchName, refNameProblem } from "../core/branches/name";
import {
  askNameValues,
  mismatchWarning,
  type NamingPattern,
  type NamingSettings,
  type NamingUi,
} from "./namingFlow";
import {
  decideCheckout,
  type CheckoutChoice,
  type CheckoutMode,
} from "../core/worktrees/worktrees";
import { orderForPicker, type WorkspaceTarget } from "../core/branches/workspace";
import type { BranchRef, Known, PullRequestFact } from "../core/sidebar/inputs";

// The write slice of 007 (stories 2 and 4): create a branch from a work item and link it, check it
// out, delete the branches of finished pull requests. The flows speak to VS Code through the
// ports below (no `vscode` import here), so they are tested with fakes; `branchUi.ts` is the real
// implementation. Every write is asked for (constitution III); nothing is ever discarded or forced.

const FEATURE = "branches";

export const LINK_AND_CHECK_OUT = "Link and check out";
export const LINK_ONLY = "Link only";
export const CHECK_OUT = "Check out";
export const NOT_NOW = "Not now";
export const OPEN_IN_WORKTREE = "Open in a worktree";
export const STASH_AND_SWITCH = "Stash and switch";
export const BRING_THE_CHANGES = "Bring the changes";
export const DELETE = "Delete";
export const REMOVE_WORKTREE_AND_DELETE = "Remove worktree and delete";

interface BranchItem {
  id: number;
  title: string;
  type: string;
}

export interface BranchContext {
  org: string;
  project: string;
  projectId: string;
  userName: string;
  /** The listed work items a branch can be made for, with their task rows. */
  cards: readonly (BranchItem & { rows?: readonly BranchItem[] })[];
  /** 007's deletable branches (detection of the read slice). */
  deletable: Known<BranchRef[]>;
  /** 008's pull requests, for the head a branch had when its pull request merged. */
  pullRequests: Known<PullRequestFact[]>;
  /** The repository of this window, when it is an Azure Repos one. */
  windowRepo?: { org: string; project: string; repo: string };
}

export interface BranchApi {
  repositories(org: string, project: string): Promise<GitRepository[]>;
  refs(org: string, repoId: string): Promise<{ refs: GitRef[]; complete: boolean }>;
  refHead(org: string, repoId: string, branch: string): Promise<string | undefined>;
  createRef(
    org: string,
    repoId: string,
    branch: string,
    commitId: string,
  ): Promise<{ created: boolean; status: string }>;
  deleteRef(
    org: string,
    repoId: string,
    branch: string,
    head: string,
  ): Promise<{ deleted: boolean; status: string }>;
  addArtifactLink(
    org: string,
    project: string,
    workItemId: number,
    url: string,
    name: string,
  ): Promise<{ linked: boolean }>;
}

export interface Validation {
  message: string;
  severity: "error" | "warning" | "info";
}

/** A repository as the picker gets it: `inWorkspace` is undefined when git is not ready (013 R2). */
export type PickerRepository = GitRepository & {
  inWorkspace?: boolean | undefined;
  preselected?: boolean;
  isWindow?: boolean;
};

/** 013: the details panel's way in: always pick the repository, and know the item's branches. */
export interface CreateBranchOptions {
  pick: "always";
  /** The repositories the git extension has open; undefined when that is not known. */
  workspace: readonly WorkspaceTarget[] | undefined;
  /** The branches already linked to the item, to never link one twice. */
  linked?: readonly BranchRef[];
}

export interface BranchUi extends NamingUi {
  /** The input box of the new branch: its title is read again after each `changeBase`. */
  inputBranchName(o: {
    title: () => string;
    value: string;
    validate: (name: string) => Validation | undefined;
    changeBase: () => Promise<void>;
  }): Promise<string | undefined>;
  pickWorkItem(
    items: readonly { id: number; title: string; type: string }[],
  ): Promise<number | undefined>;
  pickRepository(repos: readonly PickerRepository[]): Promise<PickerRepository | undefined>;
  pickBranch(names: readonly string[], current: string | undefined): Promise<string | undefined>;
  pickMany(
    items: readonly { key: string; label: string; description: string }[],
  ): Promise<string[]>;
  /** A modal; resolves to the button pressed, undefined on Cancel or Escape. */
  modal(o: {
    message: string;
    detail?: string;
    buttons: readonly string[];
  }): Promise<string | undefined>;
  /** A notification with buttons; undefined when dismissed. */
  info(message: string, ...buttons: string[]): Promise<string | undefined>;
  warn(message: string): Promise<void>;
  error(message: string): Promise<void>;
}

/** A clone of the repository in this window. */
export interface LocalRepo {
  currentBranch(): string | undefined;
  hasChanges(): boolean;
  fetch(): Promise<void>;
  hasLocalBranch(name: string): Promise<boolean>;
  /** Switches to the branch, making it from the remote one when there is no local branch. */
  checkout(name: string): Promise<void>;
  /** Stashes the uncommitted changes (untracked files included). */
  stash(): Promise<void>;
  /** Deletes the local branch without force. */
  deleteBranch(name: string): Promise<void>;
  /** 026: the worktree that has the branch (not this window's, not the main one); none: undefined. */
  worktreeOf?(name: string): Promise<{ path: string; dirty: boolean; locked: boolean } | undefined>;
  /** 026: removes that worktree (`discardChanges`: also when it has uncommitted changes). Throws when refused. */
  removeWorktree?(path: string, discardChanges: boolean): Promise<void>;
}

export interface BranchNaming extends NamingSettings, NamingPattern {
  /** `branches.typeNames`: item type -> branch word. */
  typeNames(): Record<string, string>;
}

export interface BranchDeps {
  context(): BranchContext | undefined;
  /** `romeo-azdo.branches.nameTemplate`. */
  template(): string;
  api: BranchApi;
  ui: BranchUi;
  /** 025 US5: the lists, type words and pattern of the name; absent: the name is made as in 007. */
  naming?: BranchNaming;
  /** The clone of `repo` of this window, if any. */
  local(remote: { org: string; project: string; repo: string }): Promise<LocalRepo | undefined>;
  /** After a write: forget the repository's cached refs and refresh the sidebar. */
  changed(repoIds: readonly string[]): void;
  /** 026: `romeo-azdo.checkout.mode`. */
  checkoutMode(): CheckoutMode;
  /** 026: opens the worktree of the branch in a new window, making it first when there is none. */
  openWorktree(branch: string): Promise<void>;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const why = (e: unknown) => (e instanceof Error ? e.message : "Unknown error.");
const feature = <T>(fn: () => Promise<T>) => withFeature(FEATURE, fn);

/** The repository a branch goes to: this window's, else the only one, else the user's pick. */
async function chooseRepository(
  deps: BranchDeps,
  ctx: BranchContext,
  repos: readonly GitRepository[],
  opts?: CreateBranchOptions,
): Promise<PickerRepository | undefined> {
  if (repos.length === 0) {
    await deps.ui.error("This project has no repository.");
    return undefined;
  }
  if (opts?.pick === "always") {
    // 013: the picker is always shown, workspace repositories first, the window's preselected.
    const ordered = orderForPicker(
      repos,
      { org: ctx.org, project: ctx.project },
      opts.workspace,
      ctx.windowRepo,
    );
    return deps.ui.pickRepository(ordered);
  }
  const w = ctx.windowRepo;
  const mine =
    w && same(w.org, ctx.org) && same(w.project, ctx.project)
      ? repos.find((r) => same(r.name, w.repo))
      : undefined;
  if (mine) return mine;
  if (repos.length === 1) return repos[0];
  return deps.ui.pickRepository(repos);
}

/** `romeo-azdo.createBranch` (story 2, FR-003..FR-005, SC-001: two confirmations at most). */
export async function createBranch(
  deps: BranchDeps,
  workItemId?: number,
  opts?: CreateBranchOptions,
): Promise<void> {
  const { ui, api } = deps;
  const ctx = deps.context();
  if (!ctx) return ui.error("Connect to an Azure DevOps project first.");
  const id = workItemId ?? (await ui.pickWorkItem(ctx.cards));
  if (id === undefined) return;
  const card = ctx.cards.flatMap((c) => [c, ...(c.rows ?? [])]).find((c) => c.id === id);
  if (!card) return ui.error(`#${id} is not in the list. Refresh it and try again.`);

  let repos: GitRepository[];
  let refs: GitRef[];
  let repo: PickerRepository | undefined;
  try {
    repos = await feature(() => api.repositories(ctx.org, ctx.project));
    repo = await chooseRepository(deps, ctx, repos, opts);
    if (!repo) return;
    refs = (await feature(() => api.refs(ctx.org, repo!.id))).refs;
  } catch (e) {
    return ui.error(`The repositories could not be read: ${why(e)}`);
  }
  const target = repo;
  const outside = target.inWorkspace === false;
  const heads = new Map<string, string>();
  for (const r of refs) {
    const n = headsName(r.name);
    if (n !== undefined) heads.set(n, r.objectId);
  }
  let base = (target.defaultBranch ? headsName(target.defaultBranch) : undefined) ?? "";
  if (!heads.has(base)) {
    const picked = await ui.pickBranch([...heads.keys()], undefined);
    if (!picked) return;
    base = picked;
  }

  const template = deps.template();
  const naming = deps.naming;
  let values: Record<string, string> = {};
  if (naming) {
    const asked = await askNameValues(ui, naming, {
      template,
      known: ["id", "title", "type", "user"],
    });
    if (asked === undefined) return;
    values = asked;
  }
  const custom = naming !== undefined && template !== DEFAULT_NAME_TEMPLATE;
  const pattern = naming?.pattern();
  const name = await ui.inputBranchName({
    title: () =>
      `${custom ? `${template}: ` : ""}Branch for #${id} in ${target.name}, from ${base}`,
    value: branchName(
      template,
      { id, title: card.title, type: card.type, user: ctx.userName },
      naming ? { typeNames: naming.typeNames(), values } : {},
    ),
    validate: (n) => {
      const problem = refNameProblem(n);
      if (problem) return { message: problem, severity: "error" };
      const miss = pattern ? mismatchWarning(pattern, n) : undefined;
      if (miss) return { message: miss, severity: "warning" };
      const sign = outside
        ? ` ${target.name} is not in this workspace: you can't check this branch out here.`
        : "";
      if (heads.has(n))
        return {
          message: `This branch exists: it will be linked instead.${sign}`,
          severity: "info",
        };
      if (outside) return { message: sign.trim(), severity: "info" };
      return undefined;
    },
    changeBase: async () => {
      const picked = await ui.pickBranch([...heads.keys()], base);
      if (picked) base = picked;
    },
  });
  if (name === undefined) return;

  let exists = heads.has(name);
  // Story 2, scenario 3: a branch already linked to the item is never linked twice.
  const alreadyLinked = (opts?.linked ?? []).some(
    (b) => same(b.repoId, target.id) && b.branch === name,
  );
  let checkOutAfter: boolean;
  if (exists && alreadyLinked) {
    checkOutAfter = false;
  } else if (exists) {
    const choice = await ui.modal({
      message: `${name} already exists in ${target.name}. Link it to #${id}?`,
      // Outside the workspace there is no clone to check out in: link only.
      buttons: outside ? [LINK_ONLY] : [LINK_AND_CHECK_OUT, LINK_ONLY],
    });
    if (choice === undefined) return;
    checkOutAfter = choice === LINK_AND_CHECK_OUT;
  } else {
    const baseHead = heads.get(base);
    if (!baseHead) return ui.error(`${base} was not found in ${target.name}.`);
    try {
      const made = await feature(() => api.createRef(ctx.org, target.id, name, baseHead));
      if (made.created) checkOutAfter = false;
      else if (made.status === "staleOldObjectId") {
        exists = true; // made by someone between the read and now
        checkOutAfter = false;
      } else return ui.error(`The branch was not created (${made.status}).`);
    } catch (e) {
      return ui.error(`The branch ${name} was not created: ${why(e)}`);
    }
  }

  try {
    if (!alreadyLinked)
      await feature(() =>
        api.addArtifactLink(
          ctx.org,
          ctx.project,
          id,
          branchLinkUrl(ctx.projectId, target.id, name),
          "Branch",
        ),
      );
  } catch (e) {
    deps.changed([target.id]);
    // FR-003: the branch stays; say it plainly.
    return ui.error(
      `The branch ${name} exists in ${target.name}, but it could not be linked to #${id}: ${why(e)}`,
    );
  }
  deps.changed([target.id]);

  if (!checkOutAfter) {
    const here = outside
      ? ` It is on the server; open a clone of ${target.name} to check it out.`
      : "";
    const message = alreadyLinked
      ? exists
        ? `${name} is already linked to #${id}.${here}`
        : `Created ${name} in ${target.name} from ${base}; it was already linked to #${id}.${here}`
      : exists
        ? `${name} is linked to #${id}.${here}`
        : `Created ${name} in ${target.name} from ${base} and linked it to #${id}.${here}`;
    if (outside) {
      await ui.info(message);
      return;
    }
    if ((await ui.info(message, CHECK_OUT, NOT_NOW)) !== CHECK_OUT) return;
  }
  await checkOutBranch(deps, target, name);
}

/**
 * Check out (FR-005): fetch, then switch; uncommitted changes are asked about, never discarded.
 * True when the branch is checked out at the end (switched, already there, or opened in a worktree),
 * false otherwise. 026: `checkout.mode` decides between switching here and a worktree; an explicit
 * `choice` (Review's own pick) skips the mode and the question.
 */
export async function checkOutBranch(
  deps: BranchDeps,
  repo: Pick<GitRepository, "name">,
  branch: string,
  choice?: CheckoutChoice,
): Promise<boolean> {
  const { ui } = deps;
  const ctx = deps.context();
  if (!ctx) return false;
  const local = await deps.local({ org: ctx.org, project: ctx.project, repo: repo.name });
  if (!local) {
    await ui.info(`To check out ${branch}, open a clone of ${repo.name} in this window.`);
    return false;
  }
  if (local.currentBranch() === branch) {
    await ui.info(`${branch} is already checked out.`);
    return true;
  }
  const dirty = local.hasChanges();
  const decision = decideCheckout({
    mode: deps.checkoutMode(),
    dirty,
    ...(choice ? { choice } : {}),
  });
  if (decision === "worktree") return openInWorktree(deps, branch);
  try {
    await local.fetch();
  } catch (e) {
    await ui.error(`The branch could not be fetched, so it was not checked out: ${why(e)}`);
    return false;
  }
  let stash = false;
  if (dirty) {
    // "ask" offers the worktree too; branch mode and an explicit "here" keep today's two choices.
    const picked = await ui.modal({
      message: `Switch to ${branch}?`,
      detail:
        decision === "ask"
          ? "You have uncommitted changes. Use a worktree for the branch, stash them and switch, or bring them to the new branch. Nothing is discarded."
          : "You have uncommitted changes. Stash them and switch, or bring them to the new branch. Nothing is discarded.",
      buttons:
        decision === "ask"
          ? [OPEN_IN_WORKTREE, STASH_AND_SWITCH, BRING_THE_CHANGES]
          : [STASH_AND_SWITCH, BRING_THE_CHANGES],
    });
    if (picked === undefined) return false;
    if (picked === OPEN_IN_WORKTREE) return openInWorktree(deps, branch);
    stash = picked === STASH_AND_SWITCH;
  }
  try {
    if (stash) await local.stash();
  } catch (e) {
    await ui.error(`The changes could not be stashed, so nothing was switched: ${why(e)}`);
    return false;
  }
  try {
    await local.checkout(branch);
  } catch (e) {
    await ui.error(
      `Could not switch to ${branch}: ${why(e)} ${stash ? "Your changes are in the stash (git stash pop)." : "Your changes are untouched."}`,
    );
    return false;
  }
  await ui.info(
    stash
      ? `Switched to ${branch}. Your changes are in the stash (git stash pop brings them back).`
      : `Switched to ${branch}.`,
  );
  return true;
}

/** 026: the worktree of the branch in a new window; it reports its own problems. */
async function openInWorktree(deps: BranchDeps, branch: string): Promise<boolean> {
  try {
    await deps.openWorktree(branch);
    return true;
  } catch (e) {
    await deps.ui.error(`The worktree of ${branch} could not be opened: ${why(e)}`);
    return false;
  }
}

/** What 008 says the head of the branch was when its pull request merged. */
function mergedHead(
  prs: readonly PullRequestFact[],
  repoId: string,
  branch: string,
): string | undefined {
  return prs
    .filter(
      (p) =>
        p.mine &&
        p.status === "completed" &&
        same(p.repoId, repoId) &&
        p.sourceBranch === branch &&
        p.sourceCommit,
    )
    .sort((a, b) => (b.closedAt ?? "").localeCompare(a.closedAt ?? ""))[0]?.sourceCommit;
}

/**
 * 026 FR-001: removes the worktree that has the branch, before the branch goes. Locked: refused.
 * With uncommitted changes it says they will be lost and goes on only on confirmation. Returns why
 * it was refused (the branch is then kept everywhere), undefined when there is none or it is gone.
 */
async function removeItsWorktree(
  ui: BranchUi,
  local: LocalRepo,
  branch: string,
): Promise<string | undefined> {
  const wt = await local.worktreeOf?.(branch);
  if (!wt) return undefined;
  if (wt.locked) return `its worktree at ${wt.path} is locked; git worktree unlock first`;
  if (wt.dirty) {
    const ok = await ui.modal({
      message: `Remove the worktree of ${branch}?`,
      detail: `${wt.path} has uncommitted changes that will be lost.`,
      buttons: [REMOVE_WORKTREE_AND_DELETE],
    });
    if (ok !== REMOVE_WORKTREE_AND_DELETE)
      return `its worktree at ${wt.path} has uncommitted changes`;
  }
  try {
    await local.removeWorktree?.(wt.path, wt.dirty);
  } catch (e) {
    return `its worktree at ${wt.path} could not be removed: ${why(e)}`;
  }
  return undefined;
}

/**
 * `romeo-azdo.deleteBranches` (story 4, FR-006, SC-003). With `only` (012's details panel) it is narrowed
 * to that one branch: no picker, every other check and the confirmation stay.
 */
export async function deleteBranches(deps: BranchDeps, only?: BranchRef): Promise<void> {
  const { ui, api } = deps;
  const ctx = deps.context();
  if (!ctx) return ui.error("Connect to an Azure DevOps project first.");
  if (ctx.deletable.status !== "known") {
    await ui.info("The branches that can be deleted are not known yet. Refresh and try again.");
    return;
  }
  const all = ctx.deletable.value;
  const candidates = only
    ? all.filter((b) => same(b.repoId, only.repoId) && b.branch === only.branch)
    : all;
  if (only && candidates.length === 0) {
    await ui.info(`${only.branch} is not a branch that can be deleted (yet).`);
    return;
  }
  if (candidates.length === 0) {
    await ui.info("No branch of your finished pull requests is left to delete.");
    return;
  }
  let repos: GitRepository[];
  try {
    repos = await feature(() => api.repositories(ctx.org, ctx.project));
  } catch (e) {
    return ui.error(`The repositories could not be read: ${why(e)}`);
  }
  const nameOf = (repoId: string) => repos.find((r) => same(r.id, repoId))?.name ?? repoId;
  const key = (b: BranchRef) => `${b.repoId.toLowerCase()}\n${b.branch}`;
  const keys = only
    ? candidates.map(key)
    : await ui.pickMany(
        candidates.map((b) => ({ key: key(b), label: b.branch, description: nameOf(b.repoId) })),
      );
  const chosen = candidates.filter((b) => keys.includes(key(b)));
  if (chosen.length === 0) return;

  const ok = await ui.modal({
    message:
      chosen.length === 1
        ? `Delete ${chosen[0]!.branch} on the server and locally?`
        : `Delete ${chosen.length} branches on the server and locally?`,
    detail: `${chosen.map((b) => `${nameOf(b.repoId)}: ${b.branch}`).join("\n")}\n\nA branch that moved since its pull request merged is kept.`,
    buttons: [DELETE],
  });
  if (ok !== DELETE) return;

  const prs = ctx.pullRequests.status === "known" ? ctx.pullRequests.value : [];
  const done: string[] = [];
  const kept: string[] = [];
  for (const b of chosen) {
    const label = `${nameOf(b.repoId)}: ${b.branch}`;
    const local = await deps.local({
      org: ctx.org,
      project: ctx.project,
      repo: nameOf(b.repoId),
    });
    try {
      // The server ignores oldObjectId (API-GIT-4): the head is read right before, and compared.
      const head = await feature(() => api.refHead(ctx.org, b.repoId, b.branch));
      if (head === undefined) {
        kept.push(`${label} (not on the server any more)`);
        continue;
      }
      const merged = mergedHead(prs, b.repoId, b.branch);
      if (!merged || !same(merged, head)) {
        kept.push(
          merged
            ? `${label} (it moved since its pull request merged)`
            : `${label} (its merged head is not known)`,
        );
        continue;
      }
      // 026: the worktree of the branch goes first; a refusal keeps the branch, here and there.
      if (local) {
        const refusal = await removeItsWorktree(ui, local, b.branch);
        if (refusal) {
          kept.push(`${label} (${refusal})`);
          continue;
        }
      }
      const r = await feature(() => api.deleteRef(ctx.org, b.repoId, b.branch, head));
      if (!r.deleted) {
        kept.push(`${label} (the server answered ${r.status})`);
        continue;
      }
      done.push(label);
    } catch (e) {
      kept.push(`${label} (${why(e)})`);
      continue;
    }
    if (!local) continue;
    try {
      if (local.currentBranch() === b.branch) kept.push(`${label} locally (it is checked out)`);
      else if (await local.hasLocalBranch(b.branch)) await local.deleteBranch(b.branch);
    } catch (e) {
      kept.push(`${label} locally (${why(e)})`);
    }
  }
  deps.changed([...new Set(chosen.map((b) => b.repoId.toLowerCase()))]);
  const lines = [
    done.length > 0 ? `Deleted: ${done.join("; ")}.` : "",
    kept.length > 0 ? `Kept: ${kept.join("; ")}.` : "",
  ].filter(Boolean);
  if (kept.length > 0) await ui.warn(lines.join(" "));
  else await ui.info(lines.join(" "));
}
