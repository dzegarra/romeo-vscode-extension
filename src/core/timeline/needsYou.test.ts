import { describe, expect, it } from "vitest";
import type { PullRequestAnswer } from "../answers";
import { prNeedsYou } from "./needsYou";

const ME = "me";
const OK = {
  ci: "succeeded",
  conflicts: false,
  changesRequested: false,
} as const;
const pr = (over: Partial<PullRequestAnswer> = {}): PullRequestAnswer => ({
  pullRequestId: 1,
  repository: { id: "r", name: "r" },
  status: "active",
  title: "t",
  createdBy: { id: ME, displayName: "Me" },
  creationDate: "2026-11-01T00:00:00Z",
  sourceRefName: "refs/heads/a",
  targetRefName: "refs/heads/main",
  ...over,
});
const theirs = (vote: number, over: Partial<PullRequestAnswer> = {}) =>
  pr({
    createdBy: { id: "other", displayName: "Other" },
    reviewers: [{ id: ME, displayName: "Me", vote }],
    ...over,
  });

describe("prNeedsYou", () => {
  it("is the review of someone else's PR I have not voted on", () => {
    expect(prNeedsYou(theirs(0), ME, OK)).toBe("review");
  });
  it("is not a PR I voted on, declined, or that is draft or closed", () => {
    expect(prNeedsYou(theirs(10), ME, OK)).toBeUndefined();
    expect(prNeedsYou(theirs(-5), ME, OK)).toBeUndefined();
    expect(prNeedsYou(theirs(0, { isDraft: true }), ME, OK)).toBeUndefined();
    expect(prNeedsYou(theirs(0, { status: "completed" }), ME, OK)).toBeUndefined();
  });
  it("is my PR with failed CI, conflicts or changes requested", () => {
    expect(prNeedsYou(pr(), ME, { ...OK, ci: "failed" })).toBe("ci");
    expect(prNeedsYou(pr(), ME, { ...OK, conflicts: true })).toBe("conflicts");
    expect(prNeedsYou(pr(), ME, { ...OK, changesRequested: true })).toBe("changesRequested");
  });
  it("is not my PR when nothing is wrong, or while CI runs", () => {
    expect(prNeedsYou(pr(), ME, OK)).toBeUndefined();
    expect(prNeedsYou(pr(), ME, { ...OK, ci: "running" })).toBeUndefined();
  });
  it("is not my draft or completed PR even when CI failed", () => {
    expect(prNeedsYou(pr({ isDraft: true }), ME, { ...OK, ci: "failed" })).toBeUndefined();
    expect(prNeedsYou(pr({ status: "abandoned" }), ME, { ...OK, ci: "failed" })).toBeUndefined();
  });
  it("ignores another's failed CI", () => {
    expect(prNeedsYou(theirs(10), ME, { ...OK, ci: "failed" })).toBeUndefined();
  });
});
