import { describe, expect, it } from "vitest";
import { prByBranch, recordedEvaluations } from "../../../test/support/pullRequestFixtures";
import type { PolicyEvaluation, PullRequestAnswer } from "../answers";
import { MERGE_STRATEGY_POLICY } from "./status";
import { countApprovals, feedbackReviewers, lacksFirstApproval, nextStep } from "./next";

const evalsOf = (pr: PullRequestAnswer) => recordedEvaluations("scrum", pr.pullRequestId);
const waiting = (pr: PullRequestAnswer): PullRequestAnswer => ({
  ...pr,
  reviewers: [{ id: "u2", displayName: "User 2", vote: -5 }],
});
const evaluation = (type: string, status: string, extra = {}): PolicyEvaluation => ({
  evaluationId: type + status,
  status,
  configuration: { isEnabled: true, isBlocking: true, type: { id: type }, ...extra },
});

describe("nextStep (020 FR-001) on the Scrum fixture", () => {
  it("a failed build and a reviewer waiting for the author: both steps, the feedback first", () => {
    const pr = waiting(prByBranch("scrum", "24-ci-fail"));
    expect(nextStep(pr, evalsOf(pr))).toBe("Answer User 2's feedback · Fix the build");
  });

  it("a failed build alone", () => {
    const pr = prByBranch("scrum", "24-ci-fail");
    expect(nextStep(pr, evalsOf(pr))).toBe("Fix the build · Get 1 more approval");
  });

  it("a draft with conflicts starts with publishing it", () => {
    const pr = { ...prByBranch("scrum", "24-draft"), mergeStatus: "conflicts" };
    expect(nextStep(pr, evalsOf(pr))).toMatch(/^Publish the draft · Resolve the conflicts/);
  });

  it("every blocking policy satisfied: no Next", () => {
    const pr = prByBranch("scrum", "24-ship");
    expect(nextStep(pr, evalsOf(pr))).toBeUndefined();
  });

  it("evaluations unknown: no Next, even for a draft", () => {
    const pr = { ...prByBranch("scrum", "24-draft"), mergeStatus: "conflicts" };
    expect(nextStep(pr, undefined)).toBeUndefined();
  });

  it("auto-complete set: no Next", () => {
    const pr = { ...prByBranch("scrum", "24-ci-fail"), autoCompleteSetBy: { id: "u1" } };
    expect(nextStep(pr, evalsOf(pr))).toBeUndefined();
  });

  it("a running build says to wait, a rejected reviewer vote is feedback too", () => {
    const pr = prByBranch("scrum", "24-ci-slow");
    expect(nextStep(pr, evalsOf(pr))).toContain("Wait for the build");
    const rejected = { ...pr, reviewers: [{ id: "u2", displayName: "User 2", vote: -10 }] };
    expect(nextStep(rejected, evalsOf(pr))).toMatch(/^Answer User 2's feedback · Wait/);
  });

  it("a policy is told by its type id, not by its text", () => {
    const pr = prByBranch("scrum", "24-ship");
    const renamed = [
      evaluation("0609b952-1397-4640-95ec-e00a01b2c241", "rejected", {
        type: { id: "0609B952-1397-4640-95EC-E00A01B2C241", displayName: "Anything" },
      }),
    ];
    expect(nextStep(pr, renamed)).toBe("Fix the build");
  });

  it("no reviewer policy and nobody approved: No approvals yet", () => {
    const pr = prByBranch("scrum", "24-ship");
    const none = { ...pr, reviewers: [] };
    expect(lacksFirstApproval(none, [])).toBe(true);
    expect(nextStep(none, [])).toBe("No approvals yet");
  });
});

describe("the helpers", () => {
  const author = { id: "a", displayName: "You" };
  it("countApprovals: people only, the author when asked", () => {
    const pr = {
      createdBy: author,
      reviewers: [
        { id: "a", displayName: "You", vote: 10 },
        { id: "b", displayName: "User 2", vote: 5 },
        { id: "g", displayName: "Team", vote: 10, isContainer: true },
        { id: "c", displayName: "User 3", vote: 10, hasDeclined: true },
      ],
    };
    expect(countApprovals(pr, false)).toBe(1);
    expect(countApprovals(pr, true)).toBe(2);
  });

  it("feedbackReviewers: a group only without a member of it", () => {
    const group = { id: "g", displayName: "Team", vote: -5, isContainer: true };
    const person = { id: "b", displayName: "User 2", vote: -5 };
    expect(feedbackReviewers({ createdBy: author, reviewers: [group] })).toEqual(["Team"]);
    expect(feedbackReviewers({ createdBy: author, reviewers: [group, person] })).toEqual([
      "User 2",
    ]);
  });

  it("feedbackReviewers: an answered -5 (and its group's vote) asks for nothing", () => {
    const group = { id: "g", displayName: "Team", vote: -5, isContainer: true };
    const person = { id: "b", displayName: "User 2", vote: -5 };
    const sys = (id: number, type: string, at: string, by: string) => ({
      id,
      publishedDate: at,
      properties: { CodeReviewThreadType: { $value: type } },
      comments: [{ id: 1, commentType: "system", author: { id: by } }],
    });
    const threads = [
      sys(1, "VoteUpdate", "2026-12-03T17:00:00Z", "b"),
      sys(2, "RefUpdate", "2026-12-15T11:00:00Z", "tfs"),
    ];
    expect(feedbackReviewers({ createdBy: author, reviewers: [group, person] }, threads)).toEqual(
      [],
    );
  });
});

describe("the merge strategy policy (021 FR-012)", () => {
  it("is no step of Next, alone or with others", () => {
    const pr = prByBranch("scrum", "24-ci-fail");
    const strategy = evaluation(MERGE_STRATEGY_POLICY, "rejected");
    expect(nextStep(pr, [strategy])).toBe("No approvals yet");
    expect(nextStep(pr, [strategy, ...evalsOf(pr)])).toBe(nextStep(pr, evalsOf(pr)));
  });
});
