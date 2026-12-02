import { describe, expect, it } from "vitest";
import { known, UNKNOWN, NO_PULL_REQUEST_FACTS, NO_REVIEW_FACTS } from "./inputs";
import { AS_OF, pullRequest, review } from "./testing/facts";
import { buildTabs } from "./tabs";

const failed = { status: "failed", reason: "network" } as const;

describe("buildTabs (010 T017, FR-003, FR-014)", () => {
  it("Work counts the cards after filters, in words", () => {
    const t = buildTabs({
      workCount: 7,
      pullRequests: NO_PULL_REQUEST_FACTS,
      reviews: NO_REVIEW_FACTS,
    });
    expect(t.work).toEqual({ count: 7, highlight: false, label: "Work, 7 items" });
    expect(
      buildTabs({ workCount: 1, pullRequests: NO_PULL_REQUEST_FACTS, reviews: NO_REVIEW_FACTS })
        .work.label,
    ).toBe("Work, 1 item");
  });

  it("before the first read: Now and PRs without a number", () => {
    const t = buildTabs({
      workCount: 3,
      pullRequests: NO_PULL_REQUEST_FACTS,
      reviews: NO_REVIEW_FACTS,
    });
    expect(t.now).toEqual({ highlight: false, label: "Now" });
    expect(t.prs).toEqual({ highlight: false, label: "PRs" });
  });

  it("Now: the queue count, highlighted, in words", () => {
    const t = buildTabs({
      workCount: 3,
      queueCount: 3,
      pullRequests: NO_PULL_REQUEST_FACTS,
      reviews: { waiting: known([review()], AS_OF) },
    });
    expect(t.now).toEqual({ count: 3, highlight: true, label: "Now, 3 need you" });
    const none = buildTabs({
      workCount: 3,
      queueCount: 0,
      pullRequests: NO_PULL_REQUEST_FACTS,
      reviews: { waiting: known([], AS_OF) },
    });
    expect(none.now).toEqual({ count: 0, highlight: false, label: "Now, nothing needs you" });
  });

  it("Now with an unknown count: the tab without a number", () => {
    const t = buildTabs({
      workCount: 3,
      pullRequests: NO_PULL_REQUEST_FACTS,
      reviews: { waiting: failed },
    });
    expect(t.now).toEqual({ highlight: false, label: "Now" });
  });

  it('PRs reads "reviews · mine"; a 0 part is left out', () => {
    const t = buildTabs({
      workCount: 0,
      pullRequests: {
        mine: known([pullRequest({ id: 1 }), pullRequest({ id: 2, status: "completed" })], AS_OF),
        linked: UNKNOWN,
      },
      reviews: { waiting: known([review(), review({ order: 1 })], AS_OF) },
    });
    expect(t.prs).toEqual({
      count: 3,
      reviews: 2,
      mine: 1,
      highlight: true,
      label: "PRs, 2 to review, 1 of yours",
    });
    const noReviews = buildTabs({
      workCount: 0,
      pullRequests: { mine: known([pullRequest()], AS_OF), linked: UNKNOWN },
      reviews: { waiting: known([], AS_OF) },
    });
    expect(noReviews.prs).toEqual({
      count: 1,
      mine: 1,
      highlight: false,
      label: "PRs, 1 of yours",
    });
  });

  it("the reviews count is what the box shows: optional reviews only when the option is on (020 FR-005)", () => {
    const input = {
      workCount: 0,
      pullRequests: NO_PULL_REQUEST_FACTS,
      reviews: {
        waiting: known([review({ required: true }), review({ order: 1, required: false })], AS_OF),
      },
    };
    expect(buildTabs(input).prs).toMatchObject({ reviews: 1, label: "PRs, 1 to review" });
    expect(buildTabs({ ...input, includeOptional: true }).prs).toMatchObject({ reviews: 2 });
    const onlyOptional = {
      ...input,
      reviews: { waiting: known([review({ required: false })], AS_OF) },
    };
    expect(buildTabs(onlyOptional).prs).toMatchObject({ count: 0, highlight: false });
  });

  it("a failed source hides its part rather than showing 0 (FR-003)", () => {
    const t = buildTabs({
      workCount: 0,
      pullRequests: { mine: known([pullRequest()], AS_OF), linked: UNKNOWN },
      reviews: { waiting: failed },
    });
    expect(t.prs).toEqual({ count: 1, mine: 1, highlight: false, label: "PRs, 1 of yours" });
    expect(t.prs).not.toHaveProperty("reviews");
    const both = buildTabs({
      workCount: 0,
      pullRequests: { mine: failed, linked: UNKNOWN },
      reviews: { waiting: failed },
    });
    expect(both.prs).toEqual({ highlight: false, label: "PRs" });
  });

  it("nothing open: PRs says so in words, with no number", () => {
    const t = buildTabs({
      workCount: 0,
      pullRequests: { mine: known([], AS_OF), linked: UNKNOWN },
      reviews: { waiting: known([], AS_OF) },
    });
    expect(t.prs).toEqual({ count: 0, highlight: false, label: "PRs, nothing open" });
  });
});
