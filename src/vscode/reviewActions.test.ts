import { describe, expect, it, vi } from "vitest";
import type { PullRequestAnswer } from "../core/answers";
import type { CheckoutMode } from "../core/worktrees/worktrees";
import { known } from "../core/sidebar/inputs";
import { pullRequest } from "../core/sidebar/testing/facts";
import {
  HERE,
  WORKTREE,
  reviewPullRequest,
  votePullRequest,
  type ReviewContext,
  type ReviewDeps,
  type WorktreeRepo,
} from "./reviewActions";

const T = "2026-11-16T12:00:00Z";
const REMOTE = { org: "o", project: "My Agile Project", repo: "playground" };
const PR = {
  pullRequestId: 4,
  repository: { id: "r1", name: "playground" },
  status: "active",
  isDraft: false,
  title: "Pay",
  createdBy: { id: "someone", displayName: "User 2" },
  creationDate: "2026-11-16",
  sourceRefName: "refs/heads/sidebar/12-review",
  targetRefName: "refs/heads/main",
  reviewers: [{ id: "me", displayName: "User 1", vote: 0, isRequired: true }],
} as PullRequestAnswer;

function make(
  opts: {
    pr?: Partial<PullRequestAnswer>;
    ctx?: Partial<ReviewContext>;
    items?: number[];
    mode?: CheckoutMode;
    checkedOut?: boolean;
    wt?: Partial<WorktreeRepo> | null;
    picks?: (string | undefined)[];
    comment?: string | undefined;
    commentFails?: boolean;
    voteFails?: boolean;
  } = {},
) {
  const log: string[] = [];
  const picks = [...(opts.picks ?? [])];
  const pr = { ...PR, ...opts.pr } as PullRequestAnswer;
  const api = {
    pullRequest: vi.fn(async () => pr),
    workItemIds: vi.fn(async () => opts.items ?? [12, 13]),
    setVote: vi.fn(async (..._a: unknown[]) => {
      if (opts.voteFails) throw new Error("TF401027: no permission");
      return {};
    }),
    addComment: vi.fn(async (..._a: unknown[]) => {
      if (opts.commentFails) throw new Error("comment refused");
      return {};
    }),
  };
  const ui = {
    pick: vi.fn(
      async (o: { items: readonly { key: string }[] }) =>
        (picks.length ? picks.shift() : o.items[0]?.key) as never,
    ),
    inputComment: vi.fn(async () => ("comment" in opts ? opts.comment : "Looks good.")),
    info: vi.fn(async (m: string) => void log.push(`info: ${m}`)),
    warn: vi.fn(async (m: string) => void log.push(`warn: ${m}`)),
    error: vi.fn(async (m: string) => void log.push(`error: ${m}`)),
    openExternal: vi.fn(async (u: string) => void log.push(`open ${u}`)),
  };
  const wt: WorktreeRepo = {
    fetch: vi.fn(async () => void log.push("fetch")),
    root: () => "/code/playground",
    existing: vi.fn(async () => undefined),
    add: vi.fn(async (b: string) => {
      log.push(`add ${b}`);
      return `/code/playground.worktrees/${b}`;
    }),
    open: vi.fn(async (p: string) => void log.push(`open window ${p}`)),
    ...opts.wt,
  };
  const checkOut = vi.fn(async (_r: unknown, b: string) => {
    log.push(`checkout ${b}`);
    return opts.checkedOut ?? true;
  });
  const deps: ReviewDeps = {
    context: () => ({
      org: "o",
      project: "My Agile Project",
      meId: "me",
      waiting: known(
        [{ pr: pullRequest({ id: 4, repoId: "r1" }), required: true, publishedAt: T, order: 0 }],
        T,
      ),
      reviewed: undefined,
      ...opts.ctx,
    }),
    api,
    ui,
    checkOut,
    checkoutMode: () => opts.mode ?? "ask",
    worktree: async () => (opts.wt === null ? undefined : wt),
    workItemUrl: (_c, id) => `https://x/wi/${id}`,
    changed: () => void log.push("changed"),
  };
  return { deps, api, ui, log, wt, checkOut };
}

describe("reviewPullRequest (009 story 2, SC-002)", () => {
  it("check out here, then the linked work items open in the browser", async () => {
    const t = make({ picks: [HERE] });
    await reviewPullRequest(t.deps, "r1/4");
    const how = t.ui.pick.mock.calls[0]![0] as { items: { key: string; label: string }[] };
    expect(how.items.map((i) => i.label)).toEqual(["Check out here", "Open in a worktree"]);
    expect(t.checkOut).toHaveBeenCalledWith(REMOTE, "sidebar/12-review");
    expect(t.log).toEqual([
      "checkout sidebar/12-review",
      "open https://x/wi/12",
      "open https://x/wi/13",
    ]);
  });

  it("mode branch: checks out here without asking", async () => {
    const t = make({ mode: "branch" });
    await reviewPullRequest(t.deps, "r1/4");
    expect(t.ui.pick).not.toHaveBeenCalled();
    expect(t.checkOut).toHaveBeenCalledWith(REMOTE, "sidebar/12-review");
    expect(t.log[0]).toBe("checkout sidebar/12-review");
  });

  it("mode worktree: opens the worktree without asking", async () => {
    const t = make({ mode: "worktree" });
    await reviewPullRequest(t.deps, "r1/4");
    expect(t.ui.pick).not.toHaveBeenCalled();
    expect(t.checkOut).not.toHaveBeenCalled();
    expect(t.log.slice(0, 3)).toEqual([
      "fetch",
      "add sidebar/12-review",
      "open window /code/playground.worktrees/sidebar/12-review",
    ]);
  });

  it("a worktree: fetch, add, open in a new window, then the items", async () => {
    const t = make({ picks: [WORKTREE] });
    await reviewPullRequest(t.deps, "r1/4");
    expect(t.log).toEqual([
      "fetch",
      "add sidebar/12-review",
      "open window /code/playground.worktrees/sidebar/12-review",
      "open https://x/wi/12",
      "open https://x/wi/13",
    ]);
    expect(t.checkOut).not.toHaveBeenCalled();
  });

  it("an existing worktree is reused, not added again", async () => {
    const add = vi.fn(async () => "/never");
    const t = make({
      picks: [WORKTREE],
      wt: { existing: vi.fn(async () => "/code/old-place"), add },
    });
    await reviewPullRequest(t.deps, "r1/4");
    expect(add).not.toHaveBeenCalled();
    expect(t.log).toContain("open window /code/old-place");
  });

  it("the branch is already the one of this window: nothing to open, the items still open", async () => {
    const open = vi.fn(async () => undefined);
    const t = make({
      picks: [WORKTREE],
      wt: { existing: vi.fn(async () => "/code/playground"), open },
    });
    await reviewPullRequest(t.deps, "r1/4");
    expect(open).not.toHaveBeenCalled();
    expect(t.log[1]).toBe("info: sidebar/12-review is already checked out in this window.");
    expect(t.log).toContain("open https://x/wi/12");
  });

  it("no clone in this window: it says so and opens nothing", async () => {
    const t = make({ picks: [WORKTREE], wt: null });
    await reviewPullRequest(t.deps, "r1/4");
    expect(t.log).toEqual([
      "info: To open a worktree of sidebar/12-review, open a clone of playground in this window.",
    ]);
  });

  it("a checkout that was cancelled or failed opens no work item", async () => {
    const t = make({ picks: [HERE], checkedOut: false });
    await reviewPullRequest(t.deps, "r1/4");
    expect(t.api.workItemIds).not.toHaveBeenCalled();
  });

  it("a failing worktree is shown with git's message, and nothing else happens", async () => {
    const t = make({
      picks: [WORKTREE],
      wt: { add: vi.fn(async () => Promise.reject(new Error("fatal: already checked out"))) },
    });
    await reviewPullRequest(t.deps, "r1/4");
    expect(t.log.at(-1)).toBe(
      "error: The worktree of sidebar/12-review could not be opened: fatal: already checked out",
    );
    expect(t.api.workItemIds).not.toHaveBeenCalled();
  });

  it("Escape on the pick does nothing", async () => {
    const t = make({ picks: [undefined] });
    await reviewPullRequest(t.deps, "r1/4");
    expect(t.log).toEqual([]);
  });

  it("a branch that cannot be a folder name is refused before anything runs", async () => {
    const t = make({ pr: { sourceRefName: "refs/heads/a/../b" } });
    await reviewPullRequest(t.deps, "r1/4");
    expect(t.ui.error).toHaveBeenCalled();
    expect(t.ui.pick).not.toHaveBeenCalled();
  });

  it("a closed pull request is not reviewed", async () => {
    const t = make({ pr: { status: "completed" } });
    await reviewPullRequest(t.deps, "r1/4");
    expect(t.log).toEqual(["info: !4 is not open any more."]);
  });

  it("opens at most five items and says how many were left", async () => {
    const t = make({ picks: [HERE], items: [1, 2, 3, 4, 5, 6, 7] });
    await reviewPullRequest(t.deps, "r1/4");
    expect(t.ui.openExternal).toHaveBeenCalledTimes(5);
    expect(t.log.at(-1)).toBe("info: 2 more linked items were not opened.");
  });

  it("from the palette: a pick among the waiting reviews; nothing waiting says so", async () => {
    const t = make({ picks: ["r1/4", HERE] });
    await reviewPullRequest(t.deps);
    expect(t.checkOut).toHaveBeenCalled();
    const empty = make({ ctx: { waiting: known([], T) } });
    await reviewPullRequest(empty.deps);
    expect(empty.log).toEqual(["info: Nothing waits for your review."]);
    const unknown = make({ ctx: { waiting: { status: "unknown" } } });
    await reviewPullRequest(unknown.deps);
    expect(unknown.log[0]).toContain("not known yet");
  });
});

describe("votePullRequest (009 story 2, FR-004)", () => {
  it("offers the four votes, each naming its effect, then asks for a comment and votes", async () => {
    const t = make({ picks: ["10"] });
    await votePullRequest(t.deps, "r1/4");
    const pick = t.ui.pick.mock.calls[0]![0] as {
      items: { key: string; label: string; detail: string }[];
    };
    expect(pick.items.map((i) => i.label)).toEqual([
      "Approve",
      "Approve with suggestions",
      "Wait for author",
      "Reject",
    ]);
    expect(pick.items.every((i) => i.detail.length > 0)).toBe(true);
    // The role is sent as read, or the server makes a required reviewer optional (API-PR-12).
    expect(t.api.setVote).toHaveBeenCalledWith("o", "r1", 4, "me", 10, true);
    expect(t.api.addComment).toHaveBeenCalledWith("o", "r1", 4, "Looks good.");
    expect(t.log).toEqual(["changed", "info: Vote saved on !4: you approved."]);
  });

  it("a draft: no vote is asked or sent, the user is told why (API-PR-12)", async () => {
    const t = make({ pr: { isDraft: true } });
    await votePullRequest(t.deps, "r1/4");
    expect(t.ui.pick).not.toHaveBeenCalled();
    expect(t.api.setVote).not.toHaveBeenCalled();
    expect(t.log).toEqual(["info: !4 is a draft: it can be voted on once it is published."]);
  });

  it("Escape on the comment: the vote goes without one", async () => {
    const t = make({ picks: ["-5"], comment: undefined });
    await votePullRequest(t.deps, "r1/4");
    expect(t.api.setVote).toHaveBeenCalledWith("o", "r1", 4, "me", -5, true);
    expect(t.api.addComment).not.toHaveBeenCalled();
  });

  it("an empty comment is no comment", async () => {
    const t = make({ picks: ["5"], comment: "   " });
    await votePullRequest(t.deps, "r1/4");
    expect(t.api.addComment).not.toHaveBeenCalled();
  });

  it("when I voted: Reset vote is offered, marks my vote, and asks for no comment", async () => {
    const t = make({
      picks: ["0"],
      pr: { reviewers: [{ id: "me", displayName: "User 1", vote: -5 }] },
    });
    await votePullRequest(t.deps, "r1/4");
    const pick = t.ui.pick.mock.calls[0]![0] as { items: { key: string; description?: string }[] };
    expect(pick.items.at(-1)!.key).toBe("0");
    expect(pick.items.find((i) => i.key === "-5")!.description).toBe("Your current vote");
    expect(t.ui.inputComment).not.toHaveBeenCalled();
    // An optional reviewer: the role is sent as `false`.
    expect(t.api.setVote).toHaveBeenCalledWith("o", "r1", 4, "me", 0, false);
    expect(t.log).toEqual(["changed", "info: Vote saved on !4: your vote was reset."]);
  });

  it("not a reviewer yet: the vote adds me (API-PR-12), with no role", async () => {
    const t = make({ picks: ["10"], pr: { reviewers: [] } });
    await votePullRequest(t.deps, "r1/4");
    expect(t.api.setVote).toHaveBeenCalledWith("o", "r1", 4, "me", 10, undefined);
  });

  it("Escape on the vote does nothing", async () => {
    const t = make({ picks: [undefined] });
    await votePullRequest(t.deps, "r1/4");
    expect(t.api.setVote).not.toHaveBeenCalled();
    expect(t.ui.inputComment).not.toHaveBeenCalled();
  });

  it("a refused vote is shown as it is, and no comment is sent", async () => {
    const t = make({ picks: ["10"], voteFails: true });
    await votePullRequest(t.deps, "r1/4");
    expect(t.log).toEqual(["error: Your vote was not saved: TF401027: no permission"]);
    expect(t.api.addComment).not.toHaveBeenCalled();
  });

  it("a comment that fails after the vote: the vote stays, and it is said", async () => {
    const t = make({ picks: ["10"], commentFails: true });
    await votePullRequest(t.deps, "r1/4");
    expect(t.log).toEqual([
      "changed",
      "info: Vote saved on !4: you approved.",
      "warn: Your vote was saved, but the comment was not: comment refused",
    ]);
  });

  it("from the palette: the waiting reviews and my open reviewed ones, once each", async () => {
    const reviewed = known(
      [
        { pr: pullRequest({ id: 4, repoId: "r1" }), vote: 10, at: T },
        { pr: pullRequest({ id: 9, repoId: "r1", status: "active" }), vote: -5, at: T },
        { pr: pullRequest({ id: 10, repoId: "r1", status: "completed" }), vote: 10, at: T },
      ],
      T,
    );
    const t = make({ picks: [undefined], ctx: { reviewed } });
    await votePullRequest(t.deps);
    const pick = t.ui.pick.mock.calls[0]![0] as { items: { key: string; description?: string }[] };
    expect(pick.items.map((i) => i.key)).toEqual(["r1/4", "r1/9"]);
    expect(pick.items[1]!.description).toContain("You are waiting for the author");
  });
});
