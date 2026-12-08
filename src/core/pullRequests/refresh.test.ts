import { describe, expect, it } from "vitest";
import {
  PR_SLUGS,
  recordedAnswers,
  recordedEvaluations,
  recordedThreads,
} from "../../../test/support/pullRequestFixtures";
import { policyInputsOf, countUnresolvedThreads } from "./facts";
import {
  isFresh,
  policiesSettled,
  policyKey,
  PULL_REQUEST_CACHE_TTL_MS as TTL,
  shouldReadCompleted,
} from "./refresh";

const NOW = 1_000_000_000;

describe("shouldReadCompleted", () => {
  const base = { readAt: NOW - 1000, previousActiveIds: [1, 2], activeIds: [1, 2], now: NOW };
  it("reads at the first check", () => {
    expect(shouldReadCompleted({ ...base, readAt: undefined })).toBe(true);
  });
  it("keeps them while the active PRs are the same or one is opened", () => {
    expect(shouldReadCompleted(base)).toBe(false);
    expect(shouldReadCompleted({ ...base, activeIds: [1, 2, 3] })).toBe(false);
  });
  it("reads when an active PR left the list", () => {
    expect(shouldReadCompleted({ ...base, activeIds: [1] })).toBe(true);
  });
  it("reads after the TTL, the default or a given one", () => {
    expect(shouldReadCompleted({ ...base, readAt: NOW - TTL })).toBe(true);
    expect(shouldReadCompleted({ ...base, readAt: NOW - 2000, ttlMs: 1500 })).toBe(true);
    expect(shouldReadCompleted({ ...base, readAt: NOW - 1000, ttlMs: 1500 })).toBe(false);
  });
});

describe("isFresh", () => {
  it("is fresh with the same key within the TTL given", () => {
    expect(isFresh({ value: 1, key: "a", readAt: NOW - 1000 }, "a", NOW, TTL)).toBe(true);
    expect(isFresh({ value: 1, key: "a", readAt: NOW - 1000 }, "a", NOW, 500)).toBe(false);
  });
  it("is stale when the key changed, when too old, or never read", () => {
    expect(isFresh({ value: 1, key: "a", readAt: NOW - 1000 }, "b", NOW, TTL)).toBe(false);
    expect(isFresh({ value: 1, key: "a", readAt: NOW - TTL }, "a", NOW, TTL)).toBe(false);
    expect(isFresh(undefined, "a", NOW, TTL)).toBe(false);
  });
});

describe("policyKey", () => {
  const inputs = {
    sourceCommit: "abc",
    targetCommit: "tgt",
    isDraft: false,
    mergeStatus: "succeeded",
    autoCompleteBy: "u1",
    reviewers: [
      { id: "a", vote: 0, isRequired: true },
      { id: "b", vote: 10 },
    ],
    unresolvedThreads: 1,
    workItemIds: [2, 1],
  };
  it("does not depend on the order of the lists", () => {
    expect(
      policyKey({ ...inputs, reviewers: [...inputs.reviewers].reverse(), workItemIds: [1, 2] }),
    ).toBe(policyKey(inputs));
  });
  it.each([
    ["a push", { sourceCommit: "def" }],
    ["a move of the target branch", { targetCommit: "xyz" }],
    ["a publication", { isDraft: true }],
    ["a merge status", { mergeStatus: "conflicts" }],
    ["auto-complete", { autoCompleteBy: "u2" }],
    [
      "a vote",
      {
        reviewers: [
          { id: "a", vote: 10, isRequired: true },
          { id: "b", vote: 10 },
        ],
      },
    ],
    ["a resolved comment", { unresolvedThreads: 0 }],
    ["a new link", { workItemIds: [1, 2, 3] }],
  ])("changes with %s", (_, change) => {
    expect(policyKey({ ...inputs, ...change })).not.toBe(policyKey(inputs));
  });
  it("leaves unknown unresolved count and links in their own slot", () => {
    const { unresolvedThreads: _u, workItemIds: _w, ...unknown } = inputs;
    expect(policyKey(unknown)).toBe(policyKey(unknown));
    expect(policyKey(unknown)).not.toBe(policyKey({ ...unknown, unresolvedThreads: 0 }));
    expect(policyKey(unknown)).not.toBe(policyKey({ ...unknown, workItemIds: [] }));
  });
});

describe("policiesSettled", () => {
  const ev = (status: string, isEnabled = true) => ({ status, configuration: { isEnabled } });
  it("is settled when no enabled policy is queued or running", () => {
    expect(policiesSettled([ev("approved"), ev("rejected"), ev("notApplicable")])).toBe(true);
    expect(policiesSettled([])).toBe(true);
    expect(policiesSettled([ev("running", false)])).toBe(true);
  });
  it("is not settled while an enabled policy is queued or running", () => {
    expect(policiesSettled([ev("approved"), ev("running")])).toBe(false);
    expect(policiesSettled([ev("queued")])).toBe(false);
  });
  it("an expired build, queued until someone queues it again, does not keep it unsettled", () => {
    expect(policiesSettled([{ ...ev("queued"), context: { isExpired: true } }])).toBe(true);
  });
});

describe.each(PR_SLUGS.filter((s) => s !== "agile-custom"))("the %s fixture", (slug) => {
  const prs = recordedAnswers(slug);
  it("every PR has a stable key built from its answer", () => {
    expect(prs.length).toBeGreaterThan(0);
    const keys = new Set<string>();
    for (const pr of prs) {
      const threads = recordedThreads(slug, pr.pullRequestId);
      const inputs = policyInputsOf(pr, { unresolvedThreads: countUnresolvedThreads(threads) });
      expect(policyKey(inputs)).toBe(policyKey(policyInputsOf(pr, inputs)));
      keys.add(policyKey(inputs));
    }
    expect(keys.size).toBeGreaterThan(1);
  });
  it("settledness of the recorded evaluations is a boolean per PR", () => {
    for (const pr of prs)
      expect(typeof policiesSettled(recordedEvaluations(slug, pr.pullRequestId))).toBe("boolean");
  });
});
