import { describe, expect, it } from "vitest";
import { loadFixture } from "../../../test/fixtures";
import type { PullRequestAnswer } from "../answers";
import { itemLinkText, linkTone, prLinkText, waitText } from "./links";

const base = loadFixture<{ value: PullRequestAnswer[] }>(
  "agile/pullRequests/playground/pullrequests-active.json",
).value[0]!;
const ME = "me-id";
const NOW = Date.parse("2026-11-28T15:00:00Z");
const hoursAgo = (h: number): string => new Date(NOW - h * 3_600_000).toISOString();
const pr = (over: Partial<PullRequestAnswer> = {}): PullRequestAnswer => ({
  ...base,
  status: "active",
  isDraft: false,
  createdBy: { id: "ana-id", displayName: "Ana Ruiz" },
  creationDate: hoursAgo(5),
  reviewers: [{ id: ME, displayName: "Me", vote: 0 }],
  ...over,
});

describe("waitText", () => {
  it("counts hours, then days, from a moment given with now", () => {
    expect(waitText(NOW - 5 * 3_600_000, NOW)).toBe("5 h");
    expect(waitText(NOW - 10 * 60_000, NOW)).toBe("<1 h");
    expect(waitText(NOW - 47 * 3_600_000, NOW)).toBe("47 h");
    expect(waitText(NOW - 3 * 86_400_000, NOW)).toBe("3 d");
    expect(waitText(NOW + 1000, NOW)).toBe("<1 h");
  });
});

describe("prLinkText: after the bar of a PR row", () => {
  it("says who waits on the user's review", () => {
    expect(prLinkText({ pr: pr(), userId: ME })).toBe("Ana Ruiz waits");
  });
  it("says nothing when the user owes no review (voted, declined, absent, draft, closed)", () => {
    expect(
      prLinkText({
        pr: pr({ reviewers: [{ id: ME, displayName: "Me", vote: 10 }] }),
        userId: ME,
      }),
    ).toBeUndefined();
    expect(
      prLinkText({
        pr: pr({
          reviewers: [{ id: ME, displayName: "Me", vote: 0, hasDeclined: true }],
        }),
        userId: ME,
      }),
    ).toBeUndefined();
    expect(prLinkText({ pr: pr({ reviewers: [] }), userId: ME })).toBeUndefined();
    expect(prLinkText({ pr: pr({ isDraft: true }), userId: ME })).toBeUndefined();
    expect(prLinkText({ pr: pr({ status: "completed" }), userId: ME })).toBeUndefined();
    expect(prLinkText({ pr: pr({ reviewers: undefined }), userId: ME })).toBeUndefined();
  });
});

describe("itemLinkText: after the bar of an item row", () => {
  it("joins the user's review (the longest wait) and the user's items that wait on it", () => {
    const prs = [pr({ creationDate: hoursAgo(2) }), pr({ creationDate: hoursAgo(5) })];
    expect(itemLinkText({ prs, userId: ME, nowMs: NOW, waitedOnBy: [] })).toBe("your review 5 h");
    expect(itemLinkText({ prs: [], userId: ME, nowMs: NOW, waitedOnBy: [12] })).toBe(
      "your #12 waits on it",
    );
    expect(itemLinkText({ prs, userId: ME, nowMs: NOW, waitedOnBy: [12, 7] })).toBe(
      "your review 5 h · your #7, #12 waits on it",
    );
  });
  it("says nothing when nothing links the item to the user", () => {
    expect(
      itemLinkText({
        prs: [pr({ reviewers: [] })],
        userId: ME,
        nowMs: NOW,
        waitedOnBy: [],
      }),
    ).toBeUndefined();
    expect(itemLinkText({ prs: [], userId: ME, nowMs: NOW, waitedOnBy: [] })).toBeUndefined();
  });
});

describe("linkTone", () => {
  it("is the user's move for a review and a vote, and a link when only their work waits", () => {
    expect(linkTone("your review 5 h")).toBe("need");
    expect(linkTone("Ana waits")).toBe("need");
    expect(linkTone("your review 5 h · your #124 waits on it")).toBe("need");
    expect(linkTone("your #124 waits on it")).toBe("link");
  });
});
