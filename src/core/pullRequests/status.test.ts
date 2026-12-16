import { describe, expect, it } from "vitest";
import type { PolicyEvaluation, PullRequestAnswer } from "../answers";
import {
  PR_SLUGS,
  R1,
  prByBranch,
  recordedEvaluations,
  type PrSlug,
} from "../../../test/support/pullRequestFixtures";
import { MERGE_STRATEGY_POLICY, prStatus } from "./status";

const status = (slug: PrSlug, suffix: string) => {
  const pr = prByBranch(slug, suffix);
  return prStatus(pr, recordedEvaluations(slug, pr.pullRequestId));
};

describe("prStatus on the recorded seed (008 FR-006, research R5)", () => {
  it.each(PR_SLUGS)("%s", (slug) => {
    const r = R1[slug];
    const pick = (s: ReturnType<typeof prStatus>) => [s.statusId, s.ci, s.nothingBlocks];
    expect(pick(status(slug, `${r}-draft`))).toEqual(["draft", "queued", false]);
    expect(status(slug, `${r}-draft`).label).toBe("Draft");
    expect(pick(status(slug, `${r}-ci-fail`))).toEqual(["ci", "failed", false]);
    expect(status(slug, `${r}-ci-fail`).label).toBe("CI failed");
    expect(pick(status(slug, `${r}-ci-slow`))).toEqual(["ci", "running", false]);
    expect(status(slug, `${r}-ci-slow`).label).toBe("CI running");
    expect(pick(status(slug, `${r}-ci-pass`))).toEqual(["approvals", "succeeded", false]);
    expect(status(slug, `${r}-ci-pass`).label).toBe("Waiting for approval");
    expect(pick(status(slug, `${r}-waiting-author`))).toEqual([
      "changesRequested",
      "succeeded",
      false,
    ]);
    expect(status(slug, `${r}-waiting-author`).changesRequested).toBe(true);
    expect(pick(status(slug, `${r}-ship`))).toEqual(["ready", "succeeded", true]);
    expect(status(slug, `${r}-ship`).label).toBe("Ready to complete");
    expect(pick(status(slug, `${r}-auto-complete`))).toEqual(["ci", "running", false]);
    expect(status(slug, `${r}-auto-complete`).autoComplete).toBe(true);
    expect(pick(status(slug, `${r}-merged-kept`))).toEqual(["completed", "succeeded", false]);
  });
});

// Hand-made cases: a PR of the list and its evaluations (not API answers).
const pr = (o: Partial<PullRequestAnswer> = {}): PullRequestAnswer => ({
  pullRequestId: 1,
  repository: { id: "r", name: "repo" },
  status: "active",
  isDraft: false,
  title: "t",
  createdBy: { id: "me", displayName: "User 1" },
  creationDate: "2026-11-15T10:00:00Z",
  sourceRefName: "refs/heads/x",
  targetRefName: "refs/heads/main",
  mergeStatus: "succeeded",
  reviewers: [],
  ...o,
});
const ev = (
  status: PolicyEvaluation["status"],
  type = "Minimum number of reviewers",
  o: Partial<PolicyEvaluation["configuration"]> = {},
  buildId?: number,
): PolicyEvaluation => ({
  evaluationId: type,
  status,
  configuration: {
    isEnabled: true,
    isBlocking: true,
    type: {
      id: type === "Build" ? "0609b952-1397-4640-95ec-e00a01b2c241" : `id-${type}`,
      displayName: type,
    },
    ...o,
  },
  ...(buildId !== undefined ? { context: { buildId } } : {}),
});

describe("prStatus: order and edge cases (research R5)", () => {
  it("conflicts come before changes requested", () => {
    const s = prStatus(
      pr({ mergeStatus: "conflicts", reviewers: [{ id: "u2", displayName: "User 2", vote: -10 }] }),
      [],
    );
    expect([s.statusId, s.label, s.conflicts, s.changesRequested]).toEqual([
      "conflicts",
      "Conflicts",
      true,
      true,
    ]);
  });

  it("a -10 vote is changes requested", () => {
    expect(
      prStatus(pr({ reviewers: [{ id: "u2", displayName: "User 2", vote: -10 }] }), []).statusId,
    ).toBe("changesRequested");
  });

  it("a -5 answered by a later push, its threads resolved: no longer changes requested", () => {
    const sys = (id: number, type: string, at: string, by: string) => ({
      id,
      publishedDate: at,
      properties: { CodeReviewThreadType: { $value: type } },
      comments: [{ id: 1, commentType: "system", author: { id: by } }],
    });
    const waiting = pr({ reviewers: [{ id: "u2", displayName: "User 2", vote: -5 }] });
    const threads = [
      sys(1, "VoteUpdate", "2026-12-03T17:00:00Z", "u2"),
      sys(2, "RefUpdate", "2026-12-15T11:00:00Z", "tfs"),
    ];
    expect(prStatus(waiting, [], threads).changesRequested).toBe(false);
    expect(prStatus(waiting, []).changesRequested).toBe(true);
  });

  it("non-blocking and disabled evaluations do not block", () => {
    const s = prStatus(pr(), [
      ev("queued", "Comment requirements", { isBlocking: false }),
      ev("rejected", "Work item linking", { isEnabled: false }),
    ]);
    expect([s.statusId, s.nothingBlocks]).toEqual(["ready", true]);
  });

  it("an expired build (queued with the old run's id) is expired, not running; a failure wins", () => {
    const expired: PolicyEvaluation = {
      ...ev("queued", "Build", {}, 41),
      context: { buildId: 41, isExpired: true },
    };
    const s = prStatus(pr(), [expired]);
    expect([s.ci, s.statusId, s.label]).toEqual(["expired", "ci", "CI expired"]);
    expect(prStatus(pr(), [expired, { ...ev("rejected", "Build"), evaluationId: "b2" }]).ci).toBe(
      "failed",
    );
  });

  it("another policy type is named by Azure DevOps", () => {
    const s = prStatus(pr(), [ev("queued", "Work item linking")]);
    expect([s.statusId, s.label]).toEqual(["policy", "Work item linking"]);
  });

  it("a queued build with no build yet: CI queued", () => {
    const s = prStatus(pr(), [ev("queued", "Build")]);
    expect([s.statusId, s.label, s.ci]).toEqual(["ci", "CI queued", "queued"]);
  });

  it("no build policy: CI none", () => {
    expect(prStatus(pr(), [ev("approved")]).ci).toBe("none");
  });

  it("evaluations not read: CI unknown, never 'nothing blocks'", () => {
    const s = prStatus(pr(), undefined);
    expect([s.ci, s.nothingBlocks]).toEqual(["unknown", false]);
  });

  it("auto-complete set and nothing blocks", () => {
    const s = prStatus(pr({ autoCompleteSetBy: { id: "me" } }), [ev("approved")]);
    expect([s.statusId, s.label, s.nothingBlocks]).toEqual([
      "autoComplete",
      "Will complete automatically",
      true,
    ]);
  });

  it("a merge still being computed is not 'nothing blocks'", () => {
    expect(prStatus(pr({ mergeStatus: "queued" }), [ev("approved")]).nothingBlocks).toBe(false);
  });

  it("abandoned", () => {
    expect(prStatus(pr({ status: "abandoned" }), []).label).toBe("Abandoned");
  });
});

describe("approvals (010 track: Review passes once the required approvals are in)", () => {
  it.each(PR_SLUGS)("%s: waiting while the reviewers policy waits, in when it passes", (slug) => {
    const r = R1[slug];
    expect(status(slug, `${r}-ci-pass`).approvals).toBe("waiting");
    expect(status(slug, `${r}-ship`).approvals).toBe("in");
  });

  it("not known without the evaluations", () => {
    expect(prStatus(pr(), undefined).approvals).toBe("unknown");
  });

  it("without a reviewers policy: an approving vote and no request for changes", () => {
    const voted = (...votes: number[]) =>
      prStatus(
        pr({
          reviewers: votes.map((vote, i) => ({ id: `r${i}`, displayName: `User ${i}`, vote })),
        }),
        [],
      ).approvals;
    expect(voted()).toBe("waiting");
    expect(voted(10)).toBe("in");
    expect(voted(5)).toBe("in");
    expect(voted(10, -5)).toBe("waiting");
  });
});

describe("the merge strategy policy (021 FR-012, US2 scenario 2)", () => {
  const strategy = (): PolicyEvaluation => ({
    evaluationId: "ms",
    status: "rejected",
    configuration: { isEnabled: true, isBlocking: true, type: { id: MERGE_STRATEGY_POLICY } },
  });

  it("alone it never sets the status: Ready to complete", () => {
    const s = prStatus(pr(), [strategy(), ev("approved")]);
    expect([s.statusId, s.label]).toEqual(["ready", "Ready to complete"]);
  });

  it("the next real blocker shows instead", () => {
    const s = prStatus(pr(), [strategy(), ev("running", "Build", {}, 4)]);
    expect(s.statusId).toBe("ci");
  });
});
