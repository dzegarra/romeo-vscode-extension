import { describe, expect, it } from "vitest";
import type { PolicyEvaluation } from "../answers";
import { MIN_REVIEWERS_POLICY } from "../pullRequests/status";
import { policyShortfall, type PolicyReviewer } from "./policyReviewers";

const policy = (min: number | undefined, over: Partial<PolicyEvaluation["configuration"]> = {}) =>
  ({
    evaluationId: "e",
    status: "queued",
    configuration: {
      isEnabled: true,
      isBlocking: true,
      type: { id: MIN_REVIEWERS_POLICY },
      settings: min === undefined ? undefined : { minimumApproverCount: min },
      ...over,
    },
  }) as PolicyEvaluation;
const people = (...ids: string[]): PolicyReviewer[] => ids.map((id) => ({ id }));
const run = (
  reviewers: PolicyReviewer[],
  evaluations: PolicyEvaluation[] | undefined,
  authorId = "me",
) => policyShortfall({ authorId, reviewers, evaluations });

describe("policyShortfall (FR-013)", () => {
  it("counts the reviewers who can still approve against the minimum", () => {
    expect(run(people("a"), [policy(2)])).toEqual({ missing: 1, min: 2 });
    expect(run([], [policy(2)])).toEqual({ missing: 2, min: 2 });
    expect(run(people("a", "b"), [policy(2)])).toBeUndefined();
  });
  it("takes the highest minimum of several policies", () => {
    expect(run(people("a"), [policy(2), policy(3)])).toEqual({ missing: 2, min: 3 });
  });
  it("does not count those who declined, nor the author unless the creator's vote counts", () => {
    expect(run([{ id: "a", hasDeclined: true }, { id: "b" }], [policy(2)])).toEqual({
      missing: 1,
      min: 2,
    });
    expect(run(people("me", "a"), [policy(2)])).toEqual({ missing: 1, min: 2 });
    const creator = policy(2, { settings: { minimumApproverCount: 2, creatorVoteCounts: true } });
    expect(run(people("me", "a"), [creator])).toBeUndefined();
  });
  it("is silent with a group, no policy, a disabled or non blocking one, or unread data", () => {
    expect(run([{ id: "g", isContainer: true }], [policy(3)])).toBeUndefined();
    expect(run([], [])).toBeUndefined();
    expect(run([], undefined)).toBeUndefined();
    expect(run([], [policy(2, { isEnabled: false })])).toBeUndefined();
    expect(run([], [policy(2, { isBlocking: false })])).toBeUndefined();
    expect(run([], [policy(undefined)])).toBeUndefined();
  });
});
