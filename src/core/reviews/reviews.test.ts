import { describe, expect, it } from "vitest";
import { ME } from "../../../test/support/myWorkFixtures";
import { PR_SLUGS, R1, recordedAnswers } from "../../../test/support/pullRequestFixtures";
import type { PullRequestAnswer } from "../answers";
import { toFact } from "../pullRequests/facts";
import { known } from "../sidebar/inputs";
import { isWaitingForMe, reviewFacts } from "./reviews";

const T = "2026-11-15T20:00:00Z";
const activeOf = (slug: (typeof PR_SLUGS)[number]) =>
  recordedAnswers(slug).filter((p) => p.status === "active");
const factOf = (prs: PullRequestAnswer[]) => (key: string) => {
  const pr = prs.find((p) => `${p.repository.id.toLowerCase()}/${p.pullRequestId}` === key);
  return pr ? toFact(pr, undefined, ME, []) : undefined;
};

describe("reviewFacts on the recorded seed (009 story 1, T002)", () => {
  it.each(PR_SLUGS)("%s: the second identity's PRs, required first; nothing of mine", (slug) => {
    const prs = activeOf(slug);
    const out = reviewFacts(known({ prs, complete: true }, T), ME, factOf(prs));
    expect(out.status).toBe("known");
    const waiting = out.status === "known" ? out.value : [];
    expect(waiting.map((r) => [r.pr.sourceBranch, r.required, r.order])).toEqual([
      [`sidebar/${R1[slug]}-review-required`, true, 0],
      [`sidebar/${R1[slug]}-review-optional`, false, 1],
    ]);
    expect(waiting.every((r) => !r.pr.mine)).toBe(true);
    expect(waiting[0]!.publishedAt).toBe(waiting[0]!.pr.publishedAt);
  });

  it("a failed or unknown list passes through: never an empty 'nothing waits'", () => {
    const f = factOf([]);
    expect(reviewFacts({ status: "failed", reason: "network" }, ME, f)).toEqual({
      status: "failed",
      reason: "network",
    });
    expect(reviewFacts({ status: "unknown" }, ME, f)).toEqual({ status: "unknown" });
  });
});

const base = (o: Partial<PullRequestAnswer> = {}): PullRequestAnswer => ({
  pullRequestId: 7,
  repository: { id: "r", name: "repo" },
  status: "active",
  isDraft: false,
  title: "t",
  createdBy: { id: "someone", displayName: "User 2" },
  creationDate: "2026-11-10T10:00:00Z",
  sourceRefName: "refs/heads/x",
  targetRefName: "refs/heads/main",
  reviewers: [{ id: ME, displayName: "User 1", vote: 0, isRequired: true }],
  ...o,
});
const me = (o: Record<string, unknown>) => [{ id: ME, displayName: "User 1", vote: 0, ...o }];

describe("isWaitingForMe (research R1, R3, R4)", () => {
  it.each([
    ["my vote 0", base(), true],
    ["a draft", base({ isDraft: true }), false],
    ["mine", base({ createdBy: { id: ME, displayName: "User 1" } }), false],
    ["completed", base({ status: "completed" }), false],
    ["declined", base({ reviewers: me({ hasDeclined: true }) }), false],
    ["voted 10", base({ reviewers: me({ vote: 10 }) }), false],
    [
      "waiting for the author (-5): not in this slice",
      base({ reviewers: me({ vote: -5 }) }),
      false,
    ],
    [
      "only a group of mine is reviewer: not in this slice",
      base({ reviewers: [{ id: "team", displayName: "Team", vote: 0, isContainer: true }] }),
      false,
    ],
    ["no reviewer entry for me", base({ reviewers: [] }), false],
  ] as const)("%s", (_name, pr, expected) => {
    expect(isWaitingForMe(pr, ME)).toBe(expected);
  });
});

describe("order (research R2)", () => {
  it("required first, then oldest publication, then id", () => {
    const prs = [
      base({
        pullRequestId: 1,
        creationDate: "2026-11-12T00:00:00Z",
        reviewers: me({ isRequired: false }),
      }),
      base({ pullRequestId: 2, creationDate: "2026-11-14T00:00:00Z" }),
      base({ pullRequestId: 3, creationDate: "2026-11-11T00:00:00Z" }),
      base({ pullRequestId: 4, creationDate: "2026-11-11T00:00:00Z" }),
      base({
        pullRequestId: 5,
        creationDate: "2026-11-01T00:00:00Z",
        reviewers: me({ isRequired: false }),
      }),
    ];
    const out = reviewFacts(known({ prs, complete: true }, T), ME, factOf(prs));
    expect(out.status === "known" ? out.value.map((r) => r.pr.id) : []).toEqual([3, 4, 2, 5, 1]);
  });
});
