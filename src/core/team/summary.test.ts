import { describe, expect, it } from "vitest";
import { otherSummary, userSummary, type OtherSummaryInput } from "./summary";

describe("userSummary (TIMELINE-25)", () => {
  it("says what needs the user and what sleeps", () => {
    expect(userSummary({ needYou: 2, asleep: 1 })).toBe("2 need you · 1 asleep");
    expect(userSummary({ needYou: 1, asleep: 0 })).toBe("1 needs you");
    expect(userSummary({ needYou: 0, asleep: 3 })).toBe("3 asleep");
    expect(userSummary({ needYou: 0, asleep: 0 })).toBe("");
  });
});

describe("otherSummary", () => {
  const none: OtherSummaryInput = {
    name: "Ana Ruiz",
    blockingYou: [],
    reviewsForYou: 0,
    waitForReview: 0,
    waitingOnReviewers: false,
    asleep: 0,
  };
  it("is empty when there is nothing to say", () => {
    expect(otherSummary(none)).toBe("");
  });
  it("writes each part as the spec words it", () => {
    expect(otherSummary({ ...none, blockingYou: [12, 7] })).toBe("your #7, #12 waits on Ana Ruiz");
    expect(otherSummary({ ...none, reviewsForYou: 1 })).toBe("1 review for you");
    expect(otherSummary({ ...none, reviewsForYou: 2 })).toBe("2 reviews for you");
    expect(otherSummary({ ...none, waitForReview: 1 })).toBe("1 PR waits for Ana Ruiz's review");
    expect(otherSummary({ ...none, waitForReview: 3 })).toBe("3 PRs wait for Ana Ruiz's review");
    expect(otherSummary({ ...none, waitingOnReviewers: true })).toBe("waiting on reviewers");
    expect(otherSummary({ ...none, asleep: 2 })).toBe("2 asleep");
  });
  it("keeps the first three, in the spec's order", () => {
    expect(
      otherSummary({
        name: "Ana Ruiz",
        blockingYou: [3],
        reviewsForYou: 2,
        waitForReview: 1,
        waitingOnReviewers: true,
        asleep: 4,
      }),
    ).toBe("your #3 waits on Ana Ruiz · 2 reviews for you · 1 PR waits for Ana Ruiz's review");
  });
});
