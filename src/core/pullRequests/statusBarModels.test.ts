import { describe, expect, it } from "vitest";
import type { PullRequestAnswer } from "../answers";
import type { PrInput, PrSignals } from "./events";
import { eventText, myPullRequestsItem, reviewsItem, type PrStatusInput } from "./statusBarModels";

const ME = "me";
const HOUR = 3_600_000;
const ALL_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const NOW = Date.parse("2026-11-16T12:00:00Z");

const pr = (id: number, by: string, extra: Partial<PullRequestAnswer> = {}): PullRequestAnswer =>
  ({
    pullRequestId: id,
    title: `T${id}`,
    status: "active",
    createdBy: { id: by, displayName: by === ME ? "Me" : "Ana" },
    reviewers: [],
    ...extra,
  }) as PullRequestAnswer;

const none: PrSignals = { events: [], states: [] };
const mineRow = (
  p: PullRequestAnswer,
  extra: Partial<PrInput> = {},
  card = none,
): PrStatusInput => ({ input: { pr: p, meId: ME, ...extra }, card });

const rejected = (id: number) =>
  pr(id, ME, {
    reviewers: [{ id: "r", displayName: "Bo", vote: -10 }],
  } as Partial<PullRequestAnswer>);
const waiting = (id: number) =>
  pr(id, ME, {
    reviewers: [{ id: "r", displayName: "Bo", vote: -5 }],
  } as Partial<PullRequestAnswer>);

describe("myPullRequestsItem", () => {
  it("is hidden at 0 and ignores PRs of others, drafts and closed ones", () => {
    expect(myPullRequestsItem([])).toBeUndefined();
    expect(
      myPullRequestsItem([
        mineRow(pr(1, "ana")),
        mineRow(pr(2, ME, { isDraft: true })),
        mineRow(pr(3, ME, { status: "completed" })),
      ]),
    ).toBeUndefined();
  });

  it("counts the PRs that need me, error when a reason is an error", () => {
    const item = myPullRequestsItem([mineRow(waiting(1)), mineRow(rejected(2))]);
    expect(item?.text).toBe("$(git-pull-request) 2 need you");
    expect(item?.background).toBe("error");
    // Most urgent first: rejected before waiting for the author.
    expect(item?.lines[0]).toBe("!2 T2 · Rejected (Bo)");
    expect(item?.lines[1]).toBe("!1 T1 · Waiting for author (Bo)");
  });

  it("warning background when only warnings", () => {
    expect(myPullRequestsItem([mineRow(waiting(1))])?.background).toBe("warning");
  });

  it("adds the card events to the PR's line", () => {
    const card: PrSignals = {
      events: [{ kind: "newComments", count: 2, authors: ["Ana"] }],
      states: [],
    };
    const item = myPullRequestsItem([mineRow(rejected(1), {}, card)]);
    expect(item?.lines).toEqual(["!1 T1 · Rejected (Bo) · 2 new comments"]);
  });

  it("conflicts and CI are errors; unresolved comments are a warning", () => {
    const conflicts = pr(1, ME, { mergeStatus: "conflicts" });
    expect(myPullRequestsItem([mineRow(conflicts)])?.background).toBe("error");
    const unresolved = mineRow(pr(2, ME), {
      threads: [
        {
          id: 1,
          status: "active",
          comments: [{ id: 1, commentType: "text", author: { id: "x" } }],
        },
      ],
    });
    const item = myPullRequestsItem([unresolved]);
    expect(item?.background).toBe("warning");
    expect(item?.lines[0]).toContain("1 unresolved comment");
  });
});

describe("reviewsItem", () => {
  const rules = { overdueAfterDays: 2, workingDays: ALL_DAYS };
  const review = (leftHours: number): PrInput["review"] => ({
    publishedAt: NOW - (48 - leftHours) * HOUR,
    now: NOW,
    rules,
    includeOptional: false,
    remindOverdueEveryHours: 0,
  });
  const row = (id: number, leftHours: number, events: PrSignals["events"] = []): PrStatusInput => ({
    input: {
      pr: pr(id, "ana", {
        reviewers: [{ id: ME, displayName: "Me", vote: 0, isRequired: true }],
      } as Partial<PullRequestAnswer>),
      meId: ME,
      review: review(leftHours),
    },
    card: { events, states: ["toReview"] },
  });

  it("is hidden at 0 and skips PRs that are not to review", () => {
    expect(reviewsItem([])).toBeUndefined();
    expect(reviewsItem([mineRow(pr(1, ME))])).toBeUndefined();
  });

  it("N to review, no colour when fresh", () => {
    const item = reviewsItem([row(1, 40), row(2, 30)]);
    expect(item?.text).toBe("$(git-pull-request) 2 to review");
    expect(item?.background).toBeUndefined();
    expect(item?.lines[0]).toContain("!2 Ana: T2 · 1 d 6 h left");
  });

  it("warning when due soon, error when overdue, most urgent first", () => {
    expect(reviewsItem([row(1, 40), row(2, 4)])?.background).toBe("warning");
    const late = reviewsItem([row(1, 4), row(2, -3), row(3, 40)]);
    expect(late?.background).toBe("error");
    expect(late?.text).toBe("$(error) 3 to review");
    expect(late?.lines[0]).toContain("!2");
    expect(late?.lines[0]).toContain("overdue by 3 h");
  });

  it("adds the events to the line", () => {
    const item = reviewsItem([row(1, 40, [{ kind: "replied", count: 1 }])]);
    expect(item?.lines[0]).toMatch(/ · New replies in 1 of your comment$/);
  });
});

describe("eventText", () => {
  it("writes the events in a few words", () => {
    expect(eventText({ kind: "openCount", from: 3, to: 4 })).toBe("Open comments 3 → 4");
    expect(eventText({ kind: "dueSoon", leftMs: 5 * HOUR })).toBe("Due in 5 h");
    expect(eventText({ kind: "requested", required: true })).toBe("Review requested");
  });
});
