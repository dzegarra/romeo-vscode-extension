import { describe, expect, it } from "vitest";
import { ME } from "../../../test/support/myWorkFixtures";
import { PR_SLUGS, R1, recordedAnswers } from "../../../test/support/pullRequestFixtures";
import { loadFixture } from "../../../test/fixtures";
import type {
  ListAnswer,
  PullRequestAnswer,
  PullRequestIteration,
  PullRequestThread,
} from "../answers";
import { toFact } from "../pullRequests/facts";
import { known } from "../sidebar/inputs";
import { isWaitingForMe, reviewFacts, updatedSinceMyVote } from "./reviews";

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

// ---- Scenario 4 (T010): "updated since your vote", on the recorded vote-then-push case (T008).
const REV = "agile/reviews/vote-then-push";
const recorded = () => ({
  pr: loadFixture<PullRequestAnswer>(`${REV}/pullrequest.json`),
  before: {
    threads: loadFixture<ListAnswer<PullRequestThread>>(`${REV}/threads-before-push.json`).value,
    iterations: loadFixture<ListAnswer<PullRequestIteration>>(`${REV}/iterations-before-push.json`)
      .value,
  },
  after: {
    threads: loadFixture<ListAnswer<PullRequestThread>>(`${REV}/threads.json`).value,
    iterations: loadFixture<ListAnswer<PullRequestIteration>>(`${REV}/iterations.json`).value,
  },
});

describe("updatedSinceMyVote (API-PR-13)", () => {
  it("the author pushed after my -5 vote: updated", () => {
    const r = recorded();
    expect(updatedSinceMyVote(r.pr, ME, r.after)).toBe(true);
  });

  it("no push since my vote: not updated", () => {
    const r = recorded();
    expect(updatedSinceMyVote(r.pr, ME, r.before)).toBe(false);
  });

  it("only a -5 vote counts", () => {
    const r = recorded();
    const pr = { ...r.pr, reviewers: [{ ...r.pr.reviewers![0]!, vote: 10 }] };
    expect(updatedSinceMyVote(pr, ME, r.after)).toBe(false);
  });

  it("my vote is newer than the push: not updated", () => {
    const r = recorded();
    const later = r.after.threads.map((t) =>
      t.properties?.["CodeReviewThreadType"]?.$value === "VoteUpdate"
        ? { ...t, publishedDate: "2026-11-16T03:00:00Z" }
        : t,
    );
    expect(updatedSinceMyVote(r.pr, ME, { ...r.after, threads: later })).toBe(false);
  });

  it("unknown means silent: no VoteUpdate thread of mine, or only other reasons", () => {
    const r = recorded();
    expect(updatedSinceMyVote(r.pr, ME, { ...r.after, threads: [] })).toBe(false);
    const other = r.after.iterations.map((i) => ({ ...i, reason: "refresh" }));
    expect(updatedSinceMyVote(r.pr, ME, { ...r.after, iterations: other })).toBe(false);
    const someoneElse = r.after.threads.map((t) => ({
      ...t,
      comments: t.comments?.map((c) => ({ ...c, author: { id: "other" } })),
    }));
    expect(updatedSinceMyVote(r.pr, ME, { ...r.after, threads: someoneElse })).toBe(false);
  });

  it("a draft, mine or closed PR is never listed again", () => {
    const r = recorded();
    expect(updatedSinceMyVote({ ...r.pr, isDraft: true }, ME, r.after)).toBe(false);
    expect(updatedSinceMyVote({ ...r.pr, status: "completed" }, ME, r.after)).toBe(false);
    expect(
      updatedSinceMyVote({ ...r.pr, createdBy: { id: ME, displayName: "User 1" } }, ME, r.after),
    ).toBe(false);
  });
});

describe("reviewFacts with scenario 4", () => {
  it("lists the updated PR with its flag, after the required waiting one (same order rule)", () => {
    const r = recorded();
    const waiting = base({ pullRequestId: 8, creationDate: "2026-11-16T01:00:00Z" });
    const prs = [r.pr, waiting];
    const inputs = (key: string) => (key.endsWith(`/${r.pr.pullRequestId}`) ? r.after : undefined);
    const out = reviewFacts(known({ prs, complete: true }, T), ME, factOf(prs), inputs);
    const rows = out.status === "known" ? out.value : [];
    expect(rows.map((x) => [x.pr.id, x.updatedSinceVote === true])).toEqual([
      [8, false],
      [r.pr.pullRequestId, true],
    ]);
  });

  it("the iterations are not read yet: the PR stays out", () => {
    const r = recorded();
    const out = reviewFacts(
      known({ prs: [r.pr], complete: true }, T),
      ME,
      factOf([r.pr]),
      () => undefined,
    );
    expect(out.status === "known" ? out.value : null).toEqual([]);
  });
});

describe("required only through a group is not required (020 FR-005)", () => {
  it("my own reviewer entry decides: the group's flag does not make my review required", () => {
    const prs = [
      base({
        reviewers: [
          ...me({ isRequired: false }),
          { id: "team", displayName: "Team", vote: 0, isRequired: true, isContainer: true },
        ],
      }),
    ];
    const out = reviewFacts(known({ prs, complete: true }, T), ME, factOf(prs));
    expect(out.status === "known" && out.value.map((r) => r.required)).toEqual([false]);
  });
});
