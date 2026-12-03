import { withFeature } from "../azdo/feature";
import type { GitRepository, PullRequestAnswer } from "../core/answers";
import { branchProblem } from "../core/reviews/worktree";
import { recordWorktreeOrigin } from "./worktreeOrigins";
import { decideCheckout, type CheckoutMode } from "../core/worktrees/worktrees";
import { voteLabel, votePickItems, votedText, voteOf } from "../core/reviews/vote";
import type { Known, ReviewedFact, ReviewFact } from "../core/sidebar/inputs";
import { parseKey, type PickItem } from "./pullRequestActions";

// The write slice of 009 (story 2): **Review** (check the branch out here or in a worktree, then
// the linked work items open in the browser) and **Vote** (a quick pick, then an optional comment).
// The flows speak to VS Code through the ports below (no `vscode` import here), so they are tested
// with fakes; `reviewUi.ts` is the real implementation. Every write is asked for and names its
// effect (constitution III); nothing in the working tree is ever discarded.

const FEATURE = "reviews";
const MAX_ITEMS_OPENED = 5;

export const HERE = "here";
export const WORKTREE = "worktree";

export interface ReviewContext {
  org: string;
  project: string;
  meId: string;
  /** 009's lists, for the palette's pick when no card was clicked. */
  waiting: Known<ReviewFact[]>;
  reviewed: Known<ReviewedFact[]> | undefined;
}

export interface ReviewApi {
  pullRequest(org: string, id: number): Promise<PullRequestAnswer>;
  workItemIds(org: string, repoId: string, prId: number): Promise<number[]>;
  setVote(
    org: string,
    repoId: string,
    prId: number,
    meId: string,
    vote: number,
    isRequired?: boolean,
  ): Promise<unknown>;
  addComment(org: string, repoId: string, prId: number, content: string): Promise<unknown>;
}

export interface ReviewUi {
  pick<K extends string>(o: {
    title: string;
    placeholder: string;
    items: readonly PickItem<K>[];
  }): Promise<K | undefined>;
  /** An optional comment: undefined on Escape (the vote goes without one). */
  inputComment(o: { title: string; prompt: string }): Promise<string | undefined>;
  info(message: string, ...buttons: string[]): Promise<string | undefined>;
  warn(message: string): Promise<void>;
  error(message: string): Promise<void>;
  openExternal(url: string): Promise<void>;
}

/** The clone of the repository in this window, for a worktree of the branch under review. */
export interface WorktreeRepo {
  fetch(): Promise<void>;
  /** The folder of the repository itself. */
  root(): string;
  /** The folder where the branch is already checked out (this one included), if any. */
  existing(branch: string): Promise<string | undefined>;
  /** `git worktree add`, a local branch made from the remote one when there is none. */
  add(branch: string): Promise<string>;
  /** In a new window. */
  open(path: string): Promise<void>;
}

export interface ReviewDeps {
  context(): ReviewContext | undefined;
  api: ReviewApi;
  ui: ReviewUi;
  /** 007's checkout (fetch, stash or bring the changes, never lose them); true when it is done. */
  checkOut(
    remote: { org: string; project: string; repo: string },
    branch: string,
  ): Promise<boolean>;
  /** 026: `romeo-azdo.checkout.mode`: branch and worktree skip the pick below. */
  checkoutMode(): CheckoutMode;
  worktree(remote: {
    org: string;
    project: string;
    repo: string;
  }): Promise<WorktreeRepo | undefined>;
  workItemUrl(c: ReviewContext, id: number): string;
  /** After a write: refresh the sidebar's facts. */
  changed(): void;
}

const why = (e: unknown) => (e instanceof Error ? e.message : "Unknown error.");
const feature = <T>(fn: () => Promise<T>) => withFeature(FEATURE, fn);
const branchOf = (ref: string) => ref.replace(/^refs\/heads\//, "");

/** The pull request a command acts on: the card's, else a pick among the reviews. */
async function choose(
  deps: ReviewDeps,
  ctx: ReviewContext,
  key: string | undefined,
  title: string,
  includeReviewed: boolean,
): Promise<{ repoId: string; id: number } | undefined> {
  if (key !== undefined) return parseKey(key);
  const rows: PickItem<string>[] = [];
  if (ctx.waiting.status === "known")
    for (const r of ctx.waiting.value)
      rows.push({
        key: r.pr.key,
        label: `!${r.pr.id} ${r.pr.title}`,
        description: `${r.pr.repoName}: ${r.updatedSinceVote ? "updated since your vote" : r.required ? "required" : "optional"}`,
      });
  if (includeReviewed && ctx.reviewed?.status === "known")
    for (const r of ctx.reviewed.value)
      if (r.pr.status === "active" && !rows.some((x) => x.key === r.pr.key))
        rows.push({
          key: r.pr.key,
          label: `!${r.pr.id} ${r.pr.title}`,
          description: `${r.pr.repoName}: ${votedText(r.vote) ?? "voted"}`,
        });
  if (rows.length === 0) {
    await deps.ui.info(
      ctx.waiting.status === "known"
        ? "Nothing waits for your review."
        : "Your reviews are not known yet. Refresh and try again.",
    );
    return undefined;
  }
  const picked = await deps.ui.pick({ title, placeholder: "Pull request", items: rows });
  return picked === undefined ? undefined : parseKey(picked);
}

/** The pull request as it is now; an error is shown and undefined returned. */
async function read(
  deps: ReviewDeps,
  ctx: ReviewContext,
  id: number,
): Promise<PullRequestAnswer | undefined> {
  try {
    const pr = await feature(() => deps.api.pullRequest(ctx.org, id));
    if (pr.status !== "active") {
      await deps.ui.info(`!${id} is not open any more.`);
      return undefined;
    }
    return pr;
  } catch (e) {
    await deps.ui.error(`!${id} could not be read: ${why(e)}`);
    return undefined;
  }
}

/** `romeo-azdo.reviewPullRequest` (story 2, SC-002): one command, one pick, then the items open. */
export async function reviewPullRequest(deps: ReviewDeps, key?: string): Promise<void> {
  const { ui, api } = deps;
  const ctx = deps.context();
  if (!ctx) return ui.error("Connect to an Azure DevOps project first.");
  const target = await choose(deps, ctx, key, "Review a pull request", false);
  if (!target) return;
  const pr = await read(deps, ctx, target.id);
  if (!pr) return;
  const branch = branchOf(pr.sourceRefName);
  const problem = branchProblem(branch);
  if (problem) return ui.error(`!${pr.pullRequestId}: ${problem}`);
  const repo: Pick<GitRepository, "name"> = pr.repository;
  const remote = { org: ctx.org, project: ctx.project, repo: repo.name };

  const decided = decideCheckout({ mode: deps.checkoutMode(), dirty: true });
  const how =
    decided !== "ask"
      ? decided
      : await ui.pick({
          title: `Review !${pr.pullRequestId} ${pr.title}`,
          placeholder: `How do you want to read ${branch}?`,
          items: [
            {
              key: HERE,
              label: "Check out here",
              detail: `Switches this window to ${branch}. Uncommitted changes are asked about; nothing is discarded.`,
            },
            {
              key: WORKTREE,
              label: "Open in a worktree",
              detail: `A separate folder (<repo>.worktrees/${branch}) in a new window. Your work here is untouched.`,
            },
          ],
        });
  if (how === undefined) return;

  let ready = false;
  if (how === HERE) ready = await deps.checkOut(remote, branch);
  else ready = await openWorktree(deps, remote, branch, pr.pullRequestId);
  if (!ready) return;

  // The linked work items, in the browser (the Details panel of phase three will take this over).
  let ids: number[] = [];
  try {
    ids = await feature(() => api.workItemIds(ctx.org, pr.repository.id, pr.pullRequestId));
  } catch {
    return; // Unreadable links: the review itself is done (constitution II).
  }
  for (const id of ids.slice(0, MAX_ITEMS_OPENED)) await ui.openExternal(deps.workItemUrl(ctx, id));
  if (ids.length > MAX_ITEMS_OPENED)
    await ui.info(`${ids.length - MAX_ITEMS_OPENED} more linked items were not opened.`);
}

/** A worktree of the branch in `<repo>.worktrees/<branch>`, reused when it exists. */
async function openWorktree(
  deps: ReviewDeps,
  remote: { org: string; project: string; repo: string },
  branch: string,
  pullRequestId: number,
): Promise<boolean> {
  const { ui } = deps;
  const wt = await deps.worktree(remote);
  if (!wt) {
    await ui.info(
      `To open a worktree of ${branch}, open a clone of ${remote.repo} in this window.`,
    );
    return false;
  }
  try {
    await wt.fetch();
  } catch (e) {
    await ui.error(`The branch could not be fetched, so no worktree was made: ${why(e)}`);
    return false;
  }
  try {
    let path = await wt.existing(branch);
    if (path !== undefined && path === wt.root()) {
      await ui.info(`${branch} is already checked out in this window.`);
      return true;
    }
    if (path === undefined) {
      path = await wt.add(branch);
      // What the worktree is for, so it can be told from a leftover (026 US3).
      recordWorktreeOrigin({ path, branch, kind: "review", id: pullRequestId });
    }
    await wt.open(path);
    return true;
  } catch (e) {
    await ui.error(`The worktree of ${branch} could not be opened: ${why(e)}`);
    return false;
  }
}

/** `romeo-azdo.votePullRequest` (story 2): the four votes (and Reset vote), then an optional comment. */
export async function votePullRequest(deps: ReviewDeps, key?: string): Promise<void> {
  const { ui, api } = deps;
  const ctx = deps.context();
  if (!ctx) return ui.error("Connect to an Azure DevOps project first.");
  const target = await choose(deps, ctx, key, "Vote on a pull request", true);
  if (!target) return;
  const pr = await read(deps, ctx, target.id);
  if (!pr) return;
  // Azure DevOps refuses every vote on a draft (API-PR-17): say so, instead of an HTTP 400 later.
  if (pr.isDraft) {
    await ui.info(`!${pr.pullRequestId} is a draft: it can be voted on once it is published.`);
    return;
  }
  const mine = (pr.reviewers ?? []).find((r) => r.id === ctx.meId);
  const current = mine?.vote ?? 0;

  const picked = await ui.pick({
    title: `Vote on !${pr.pullRequestId} ${pr.title}`,
    placeholder: "Your vote",
    items: votePickItems(current),
  });
  const vote = picked === undefined ? undefined : voteOf(picked);
  if (vote === undefined) return;

  // A reset takes the vote back; a comment goes with a vote only.
  let comment: string | undefined;
  if (vote !== 0) {
    const text = await ui.inputComment({
      title: `${voteLabel(vote)}: !${pr.pullRequestId}`,
      prompt: "A comment for the author (optional: Enter without text or Escape to skip)",
    });
    comment = text !== undefined && text.trim() !== "" ? text.trim() : undefined;
  }

  try {
    await feature(() =>
      api.setVote(
        ctx.org,
        pr.repository.id,
        pr.pullRequestId,
        ctx.meId,
        vote,
        mine ? mine.isRequired === true : undefined,
      ),
    );
  } catch (e) {
    return ui.error(`Your vote was not saved: ${why(e)}`);
  }
  let commentFailed: string | undefined;
  if (comment !== undefined) {
    try {
      await feature(() => api.addComment(ctx.org, pr.repository.id, pr.pullRequestId, comment));
    } catch (e) {
      commentFailed = why(e);
    }
  }
  deps.changed();
  const said = vote === 0 ? "your vote was reset" : (votedText(vote) ?? "").toLowerCase();
  await ui.info(`Vote saved on !${pr.pullRequestId}: ${said}.`);
  if (commentFailed !== undefined)
    await ui.warn(`Your vote was saved, but the comment was not: ${commentFailed}`);
}
