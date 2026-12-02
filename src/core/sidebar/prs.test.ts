import { describe, expect, it } from "vitest";
import { mineCards, prCard, prsTab, reviewCard, reviewedCard } from "./prs";

const CLOCK = { meId: "me", now: Date.parse("2026-11-15T20:00:00Z") };
import { known } from "./inputs";
import { AS_OF, branchFacts, pullRequest, review } from "./testing/facts";

describe("prCard flags for the right-click menu (008 FR-004, FR-005)", () => {
  it("carries auto-complete and a failed CI only when they hold", () => {
    const plain = prCard(pullRequest(), CLOCK);
    expect(plain).not.toHaveProperty("autoComplete");
    expect(plain).not.toHaveProperty("ciFailed");
    const card = prCard(pullRequest({ autoComplete: true, ci: "failed" }), CLOCK);
    expect(card.autoComplete).toBe(true);
    expect(card.ciFailed).toBe(true);
  });
});

describe("prCard personKey (016 FR-003)", () => {
  it("carries the author's key only when the fact has one", () => {
    expect(prCard(pullRequest({ personKey: "aad.abc" }), CLOCK).personKey).toBe("aad.abc");
    expect(prCard(pullRequest(), CLOCK)).not.toHaveProperty("personKey");
  });
});

describe("the shared card of each protocol card (018 FR-005)", () => {
  it("mine, review and reviewed carry the core PullRequestCardModel with their role", () => {
    const pr = pullRequest({ mine: false, author: "User 2" });
    expect(prCard(pr, CLOCK).card.role).toBe("mine");
    const r = reviewCard(
      { pr, required: true, publishedAt: "2026-11-12T10:00:00Z", order: 0 },
      { ...CLOCK, today: "2026-11-15", workingDays: [], overdueAfterDays: 2 },
    );
    expect(r.card).toMatchObject({ role: "review", required: true });
    const d = reviewedCard({ pr, vote: 10, at: "2026-11-14T10:00:00Z" }, CLOCK);
    expect(d.card).toMatchObject({ role: "reviewed", myVote: "approved" });
  });
});

describe("the here mark of the PR cards (019b FR-005)", () => {
  const pr = pullRequest({
    mine: false,
    author: "User 2",
    repoId: "repo-a",
    sourceBranch: "feature/pay",
  });
  const here = { repoId: "repo-a", branch: "feature/pay" };
  const ctx = { today: "2026-11-15", workingDays: [], overdueAfterDays: 2 };
  const review = { pr, required: true, publishedAt: "2026-11-12T10:00:00Z", order: 0 };
  const reviewed = { pr, vote: 10, at: "2026-11-14T10:00:00Z" };

  it("current on mine, review and reviewed when the window has the branch", () => {
    const branches = branchFacts({ current: known(here, AS_OF) });
    const clock = { ...CLOCK, branches };
    expect(prCard(pr, clock).card.hereKind).toBe("current");
    expect(reviewCard(review, { ...clock, ...ctx }).card.hereKind).toBe("current");
    expect(reviewedCard(reviewed, clock).card.hereKind).toBe("current");
  });

  it("worktree when another worktree has it; none without facts or in another repository", () => {
    const wt = branchFacts({ worktrees: known([{ ...here, path: "/w" }], AS_OF) });
    expect(prCard(pr, { ...CLOCK, branches: wt }).card.hereKind).toBe("worktree");
    expect(prCard(pr, CLOCK).card).not.toHaveProperty("hereKind");
    const other = branchFacts({ current: known({ ...here, repoId: "repo-b" }, AS_OF) });
    expect(prCard(pr, { ...CLOCK, branches: other }).card).not.toHaveProperty("hereKind");
  });
});

describe("mineCards order (020 FR-014)", () => {
  it("need attention, then waiting for approval, then drafts; oldest first in each", () => {
    const ids = mineCards(
      [
        pullRequest({ id: 1, isDraft: true }),
        pullRequest({ id: 2 }),
        pullRequest({ id: 4, ci: "failed" }),
        pullRequest({ id: 3, next: "Fix the build" }),
        pullRequest({ id: 5, status: "completed", closedAt: "2026-11-14T10:00:00Z" }),
      ],
      CLOCK,
    ).map((c) => c.id);
    expect(ids).toEqual([3, 4, 2, 1, 5]);
  });
});

describe("mineCards notes (020 story 2)", () => {
  const notes = {
    behindOf: (key: string) => (key === "repo-1/2" ? { count: 4, target: "main" } : undefined),
    defaultBranch: () => "main",
  };
  it("carries behind and retarget on the card, and behind counts as need attention", () => {
    const cards = mineCards(
      [
        pullRequest({ id: 1 }),
        pullRequest({ id: 2, targetBranch: "main" }),
        pullRequest({ id: 3, targetBranch: "feature/a" }),
        pullRequest({ id: 9, status: "completed", sourceBranch: "feature/a" }),
      ],
      { ...CLOCK, notes },
    );
    expect(cards.map((c) => c.id)).toEqual([2, 1, 3, 9]);
    expect(cards[0]!.behind).toEqual({ count: 4, target: "main" });
    expect(cards[2]!.retarget).toEqual({
      kind: "merged",
      target: "feature/a",
      byPr: 9,
      base: "main",
    });
    expect(cards[1]).not.toHaveProperty("behind");
  });
  it("carries the gone note when the target branch no longer exists", () => {
    const [c] = mineCards([pullRequest({ id: 3, targetBranch: "feature/a" })], {
      ...CLOCK,
      notes: { ...notes, targetExists: () => false },
    });
    expect(c!.retarget).toEqual({ kind: "gone", target: "feature/a", base: "main" });
  });
  it("carries none without a source", () => {
    const [c] = mineCards([pullRequest({ id: 2, targetBranch: "x" })], CLOCK);
    expect(c).not.toHaveProperty("behind");
    expect(c).not.toHaveProperty("retarget");
  });
});

describe("the reviews box (020 FR-005, FR-006)", () => {
  const NOW = new Date(2026, 10, 18, 12).getTime(); // Wednesday
  const ctx = {
    ...CLOCK,
    now: NOW,
    today: "2026-11-18",
    workingDays: ["monday", "tuesday", "wednesday", "thursday", "friday"],
    overdueAfterDays: 2,
  };
  const at = (day: number, h: number) => new Date(2026, 10, day, h).toISOString();
  const rev = (id: number, required: boolean, publishedAt: string, ci?: "running") =>
    review({
      pr: pullRequest({ mine: false, author: "User 2", id, ...(ci ? { ci } : {}) }),
      required,
      publishedAt,
      order: id,
    });
  const waiting = known(
    [
      rev(1, false, at(10, 9)),
      rev(2, true, at(17, 9)),
      rev(3, true, at(12, 9)),
      rev(4, true, at(11, 9), "running"),
      rev(5, true, at(18, 8)),
    ],
    AS_OF,
  );
  const box = (extra: object = {}) => {
    const s = prsTab({ waiting }, { mine: known([], AS_OF) }, { ...ctx, ...extra }).reviews;
    if (!("cards" in s)) throw new Error("section expected");
    return s;
  };

  it("required first, then the oldest; optional ones only on request, after the required", () => {
    expect(box().cards.map((c) => c.id)).toEqual([4, 3, 2, 5]);
    expect(box().hiddenOptional).toBe(1);
    const all = box({ includeOptional: true });
    expect(all.cards.map((c) => c.id)).toEqual([4, 3, 2, 5, 1]);
    expect(all).not.toHaveProperty("hiddenOptional");
  });

  it("counts the late required ones; a running CI has no clock and is not late", () => {
    const s = box({ includeOptional: true });
    expect(s).toMatchObject({ overdue: 1, dueSoon: 1 });
    const byId = (id: number) => s.cards.find((c) => c.id === id)!;
    expect(byId(3)).toMatchObject({ overdue: true, clock: { pct: 100, tone: "overdue" } });
    expect(byId(2).clock?.tone).toBe("soon");
    expect(byId(5).clock?.tone).toBe("fresh");
    expect(byId(4)).not.toHaveProperty("clock");
    expect(byId(4).overdue).toBe(false);
    expect(byId(1)).not.toHaveProperty("clock");
    expect(byId(1).overdue).toBe(false);
  });

  it("no counts when nothing is late", () => {
    const s = box({ overdueAfterDays: 0 });
    expect(s).not.toHaveProperty("overdue");
    expect(s).not.toHaveProperty("dueSoon");
  });
});

describe("review notes of a review card (020 story 4)", () => {
  const ctx = { ...CLOCK, today: "2026-11-15", workingDays: [], overdueAfterDays: 2 };
  const rev = (extra = {}) =>
    review({ pr: pullRequest({ mine: false, author: "User 2", ...extra }), required: true });

  it("only the notes that hold; none: no field", () => {
    expect(reviewCard(rev(), ctx)).not.toHaveProperty("reviewNotes");
    expect(reviewCard(rev(), ctx)).not.toHaveProperty("verify");
    const c = reviewCard(
      rev({ review: { myComments: { open: 1, answered: false } }, autoComplete: true }),
      ctx,
    );
    expect(c.reviewNotes).toEqual({ myComments: { open: 1, replied: false }, autoComplete: true });
  });
  it("auto-complete of a closed PR is no note", () => {
    const c = reviewCard(rev({ autoComplete: true, status: "completed" }), ctx);
    expect(c).not.toHaveProperty("reviewNotes");
  });
  it("my cards and the reviewed ones carry none", () => {
    const mine = pullRequest({ review: { approvalCompletes: true } });
    expect(prCard(mine, CLOCK)).not.toHaveProperty("reviewNotes");
    expect(
      reviewedCard({ pr: mine, vote: 10, at: "2026-11-14T10:00:00Z" }, CLOCK),
    ).not.toHaveProperty("reviewNotes");
  });
  it("verify comes from the context's function", () => {
    const c = reviewCard(rev({ workItemIds: [3, 1] }), {
      ...ctx,
      verifyOf: (ids) => ids.filter((i) => i > 1),
    });
    expect(c.verify).toEqual([3]);
  });
});
