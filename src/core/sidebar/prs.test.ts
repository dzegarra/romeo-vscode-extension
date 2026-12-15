import { describe, expect, it } from "vitest";
import { isCompletedWithin, mineCards, prCard, prsTab, reviewCard, reviewedCard } from "./prs";
import type { ReviewedPeriod } from "./prOptions";
import type { RunModel } from "../ci/pipelines";
import { recordedThreads } from "../../../test/support/pullRequestFixtures";

const CLOCK = { meId: "me", now: Date.parse("2026-11-15T20:00:00Z") };
import { known } from "./inputs";
import type { PrEvent, PrSignals } from "../pullRequests/events";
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

describe("the repository of a card (021 FR-006)", () => {
  const other = pullRequest({ repoId: "repo-x", repoName: "other-repo" });
  const open = (repoId: string) => ({
    ...CLOCK,
    branches: branchFacts({ current: known({ repoId, branch: "main" }, AS_OF) }),
  });
  it("named when the open repository is another one; silent when it is the same or unknown", () => {
    expect(prCard(other, open("repo-1")).card.repo).toBe("other-repo");
    expect(prCard(other, open("repo-x")).card).not.toHaveProperty("repo");
    expect(prCard(other, CLOCK).card).not.toHaveProperty("repo");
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
      rev(2, true, at(16, 15)),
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

  it("due soon follows dueSoonHours (021 FR-009): 6 by default", () => {
    const byId = (s: ReturnType<typeof box>, id: number) => s.cards.find((c) => c.id === id)!;
    expect(byId(box(), 5).clock?.tone).toBe("fresh");
    expect(byId(box({ dueSoonHours: 48 }), 5).clock?.tone).toBe("soon");
    expect(byId(box({ dueSoonHours: 0 }), 2).clock?.tone).toBe("fresh");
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
    const c = reviewCard(rev({ review: { myComments: { open: 1 } }, autoComplete: true }), ctx);
    expect(c.reviewNotes).toEqual({ myComments: { open: 1 }, autoComplete: true });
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

describe("My pull requests: periods, drafts and phases (020 US5)", () => {
  // Now: Sunday 15 Nov 2026 20:00 UTC.
  const ctx = {
    ...CLOCK,
    today: "2026-11-15",
    workingDays: [],
    overdueAfterDays: 2,
  };
  const hoursAgo = (h: number) => new Date(CLOCK.now - h * 3_600_000).toISOString();
  const done = (id: number, h: number) =>
    pullRequest({ id, status: "completed", closedAt: hoursAgo(h) });
  const prs = [
    pullRequest({ id: 1 }),
    pullRequest({ id: 2, isDraft: true }),
    done(3, 5),
    done(4, 24 * 3),
    done(5, 24 * 10),
    done(6, 24 * 20),
  ];
  const mine = (extra: object = {}) => {
    const s = prsTab(
      { waiting: known([], AS_OF) },
      { mine: known(prs, AS_OF) },
      { ...ctx, ...extra },
    ).mine;
    if (!("cards" in s)) throw new Error("section expected");
    return s;
  };

  it("isCompletedWithin: a window of 0 matches nothing; the edge counts", () => {
    expect(isCompletedWithin(done(1, 24), CLOCK.now, 24 * 3_600_000)).toBe(true);
    expect(isCompletedWithin(done(1, 25), CLOCK.now, 24 * 3_600_000)).toBe(false);
    expect(isCompletedWithin(done(1, 1), CLOCK.now, 0)).toBe(false);
    expect(isCompletedWithin(pullRequest(), CLOCK.now, 1e12)).toBe(false);
  });

  it.each([
    ["hidden", [], 4],
    ["day", [3], 3],
    ["week", [3, 4], 2],
    ["fortnight", [3, 4, 5], 1],
  ] as const)("Completed %s lists %j and counts %i hidden", (period, completed, hidden) => {
    const s = mine({ completedPeriod: period });
    expect(s.cards.filter((c) => c.completed).map((c) => c.id)).toEqual(completed);
    expect(s.hiddenCompleted).toBe(hidden);
  });

  it("without a period, every held completed PR is listed and none counted", () => {
    const s = mine();
    expect(s.cards.filter((c) => c.completed)).toHaveLength(4);
    expect(s).not.toHaveProperty("hiddenCompleted");
  });

  it("Show drafts off hides them and counts them; the order stays", () => {
    const s = mine({ showDrafts: false, completedPeriod: "day" });
    expect(s.cards.map((c) => c.id)).toEqual([1, 3]);
    expect(s.hiddenDrafts).toBe(1);
    expect(mine({ completedPeriod: "day" }).cards.map((c) => c.id)).toEqual([1, 2, 3]);
    expect(mine({ completedPeriod: "day" })).not.toHaveProperty("hiddenDrafts");
  });

  const created = "2026-11-12T09:00:00Z";
  const closed = "2026-11-13T15:00:00Z";
  const withDates = (id: number) =>
    pullRequest({
      id,
      status: "completed",
      createdAt: created,
      closedAt: closed,
      author: "User 2",
    });

  it("a completed card carries its phases from the threads held; none without them", () => {
    const threads = recordedThreads("agile", 12).map((t) => ({
      ...t,
      publishedDate: "2026-11-13T10:00:00Z",
    }));
    const section = (completedThreadsOf?: (key: string) => undefined | typeof threads) => {
      const s = prsTab(
        { waiting: known([], AS_OF) },
        { mine: known([withDates(8), withDates(9)], AS_OF) },
        {
          ...ctx,
          completedPeriod: "fortnight",
          ...(completedThreadsOf ? { completedThreadsOf } : {}),
        },
      ).mine;
      if (!("cards" in s)) throw new Error("section expected");
      return s;
    };
    const held = section((key) => (key.endsWith("/8") ? threads : undefined));
    const [a, b] = [8, 9].map((id) => held.cards.find((c) => c.id === id)!);
    expect(a!.phases?.segments.at(-1)).toMatchObject({ kind: "merge" });
    expect(a!.phases?.events.map((e) => e.kind)).toContain("approve");
    expect(a!.phases?.total).toMatch(/^\d+ (h|min)|\d+ d \d+ h$/);
    expect(b).not.toHaveProperty("phases");
    expect(b).toMatchObject({ phasesPending: true });
    expect(a).not.toHaveProperty("phasesPending");
    expect(section().cards.every((c) => !("phases" in c) && !("phasesPending" in c))).toBe(true);
  });

  it("a completed card whose threads failed is not pending: it draws its stations", () => {
    const s = prsTab(
      { waiting: known([], AS_OF) },
      { mine: known([withDates(8)], AS_OF) },
      {
        ...ctx,
        completedPeriod: "fortnight",
        completedThreadsOf: () => undefined,
        completedThreadsFailed: () => true,
      },
    ).mine;
    if (!("cards" in s)) throw new Error("section expected");
    expect(s.cards[0]).not.toHaveProperty("phasesPending");
    expect(s.cards[0]).not.toHaveProperty("phases");
  });

  it("an active card has no phases even when threads are held", () => {
    const s = prsTab(
      { waiting: known([], AS_OF) },
      { mine: known([pullRequest({ id: 1, createdAt: created })], AS_OF) },
      { ...ctx, completedThreadsOf: () => [] },
    ).mine;
    if (!("cards" in s)) throw new Error("section expected");
    expect(s.cards[0]).not.toHaveProperty("phases");
  });
});

describe("Reviewed in the reviews box (020 FR-009, FR-015)", () => {
  const ctx = { ...CLOCK, today: "2026-11-15", workingDays: [], overdueAfterDays: 2 };
  const at = (h: number) => new Date(CLOCK.now - h * 3_600_000).toISOString();
  const row = (id: number, h: number, status: "active" | "completed" = "completed") => ({
    pr: pullRequest({ id, mine: false, author: "User 2", status }),
    vote: 10,
    at: at(h),
  });
  const reviewed = known([row(1, 2), row(2, 30), row(3, 24 * 9, "active"), row(4, 24 * 13)], AS_OF);
  const ids = (reviewedPeriod?: ReviewedPeriod) => {
    const s = prsTab(
      { waiting: known([], AS_OF), reviewed },
      { mine: known([], AS_OF) },
      { ...ctx, ...(reviewedPeriod ? { reviewedPeriod } : {}) },
    ).reviews;
    if (!("cards" in s)) throw new Error("section expected");
    return s.reviewed?.map((c) => c.id);
  };

  it.each([
    [undefined, undefined],
    ["hidden", undefined],
    ["active", [3]],
    ["day", [1]],
    ["week", [1, 2]],
    ["fortnight", [1, 2, 3, 4]],
  ] as const)("period %s lists %j, latest first", (period, expected) => {
    expect(ids(period)).toEqual(expected);
  });

  it("an unread or failed history lists nothing", () => {
    for (const r of [
      { status: "unknown" } as const,
      { status: "failed", reason: "network" } as const,
    ]) {
      const s = prsTab(
        { waiting: known([], AS_OF), reviewed: r },
        { mine: known([], AS_OF) },
        { ...ctx, reviewedPeriod: "fortnight" },
      ).reviews;
      if (!("cards" in s)) throw new Error("section expected");
      expect(s.reviewed).toBeUndefined();
    }
  });
});

describe("the run foot of a card (024 PRCARD-8)", () => {
  const running: RunModel = {
    id: 72088,
    pipeline: "PR",
    definitionId: 5,
    state: "running",
    url: "",
    startTime: "2026-11-15T19:50:00Z",
  };
  const pr = pullRequest({ id: 7 });

  it("fills runFoot from the runs of the PR id; none known: no field", () => {
    const asked: number[] = [];
    const runsOf = (id: number) => {
      asked.push(id);
      return id === 7 ? [running] : [];
    };
    const card = prCard(pr, { ...CLOCK, runsOf });
    expect(asked).toEqual([7]);
    expect(card.runFoot?.ci).toMatchObject({ state: "running", runId: 72088 });
    expect(prCard(pullRequest({ id: 8 }), { ...CLOCK, runsOf })).not.toHaveProperty("runFoot");
    expect(prCard(pr, CLOCK)).not.toHaveProperty("runFoot");
  });

  it("reaches review and reviewed cards too, and does not leak into the shared card", () => {
    const runsOf = () => [running];
    const r = reviewedCard({ pr, vote: 10, at: "2026-11-14T10:00:00Z" }, { ...CLOCK, runsOf });
    expect(r.runFoot?.ci?.runId).toBe(72088);
    expect(r.card).not.toHaveProperty("runsOf");
  });
});

describe("the event notes of a card (052 FR-014)", () => {
  const signals = (events: PrSignals["events"], states: PrSignals["states"] = []): PrSignals => ({
    events,
    states,
  });
  const withEvents = (of: (key: string) => PrSignals | undefined, dismissible = true) => ({
    ...CLOCK,
    events: { of, dismissible },
  });
  const NEW: PrEvent = { kind: "newComments", count: 2, authors: ["Ana"] };

  it("carries the events, then the waiting states, as data; other states are no note", () => {
    const pr = pullRequest();
    const card = prCard(
      pr,
      withEvents(() =>
        signals([NEW, { kind: "openCount", from: 2, to: 3 }], ["needsMe", "waitingForReviewers"]),
      ),
    );
    expect(card.events).toEqual({
      notes: [NEW, { kind: "openCount", from: 2, to: 3 }, { kind: "waitingForReviewers" }],
      dismissible: true,
    });
  });

  it("is not dismissible under nextRead, and absent without notes or without the store", () => {
    const pr = pullRequest();
    expect(
      prCard(
        pr,
        withEvents(() => signals([NEW]), false),
      ).events?.dismissible,
    ).toBe(false);
    expect(
      prCard(
        pr,
        withEvents(() => signals([], ["needsMe"])),
      ).events,
    ).toBeUndefined();
    expect(
      prCard(
        pr,
        withEvents(() => undefined),
      ).events,
    ).toBeUndefined();
    expect(prCard(pr, CLOCK)).not.toHaveProperty("events");
  });

  it("counts each PR with a note once in prs.eventCount, in mine and in reviews", () => {
    const a = pullRequest({ key: "repo-1/1", id: 1 });
    const b = pullRequest({ key: "repo-1/2", id: 2 });
    const ctx = {
      ...withEvents((k) => (k === "repo-1/1" || k === "repo-1/2" ? signals([NEW]) : undefined)),
      today: "2026-11-15",
      workingDays: [],
      overdueAfterDays: 2,
    };
    const reviews = {
      waiting: known([review({ pr: a }), review({ pr: b })], AS_OF),
    };
    const tab = prsTab(reviews, { mine: known([a], AS_OF) }, ctx);
    expect(tab.eventCount).toBe(2);
    const without = prsTab(reviews, { mine: known([a], AS_OF) }, { ...ctx, events: undefined });
    expect(without).not.toHaveProperty("eventCount");
    const routed = prsTab(
      reviews,
      { mine: known([a], AS_OF) },
      { ...ctx, events: { ...ctx.events, counted: (k: string) => k === "repo-1/2" } },
    );
    expect(routed.eventCount).toBe(1);
  });
});
