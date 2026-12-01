import { describe, expect, it } from "vitest";
import { listOf, ME } from "../../../test/support/myWorkFixtures";
import {
  prByBranch,
  recordedEvaluations,
  recordedThreads,
} from "../../../test/support/pullRequestFixtures";
import type { PullRequestAnswer } from "../answers";
import {
  countUnresolvedThreads,
  fingerprint,
  linkedPullRequests,
  policyInputsOf,
  toFact,
} from "./facts";
import { policyKey } from "./refresh";

const details = (pr: PullRequestAnswer) => ({
  evaluations: recordedEvaluations("scrum", pr.pullRequestId),
  threads: recordedThreads("scrum", pr.pullRequestId),
});

describe("toFact (008 data-model, T006)", () => {
  it("a published PR of mine: key, branch, author, published at its creation (no draft update)", () => {
    const pr = prByBranch("scrum", "24-ci-fail");
    const f = toFact(pr, details(pr), ME, [24]);
    expect(f).toMatchObject({
      key: `${pr.repository.id}/${pr.pullRequestId}`,
      repoId: pr.repository.id,
      repoName: pr.repository.name,
      id: pr.pullRequestId,
      sourceBranch: "sidebar/24-ci-fail",
      mine: true,
      author: "User 1",
      isDraft: false,
      status: "active",
      publishedAt: pr.creationDate,
      statusId: "ci",
      ci: "failed",
      unresolvedComments: 0,
      workItemIds: [24],
    });
    expect(f.closedAt).toBeUndefined();
  });

  it("the author's key is the descriptor, else the avatar link's last segment, else none (016)", () => {
    const pr = prByBranch("scrum", "24-ci-fail");
    const by = (createdBy: Partial<PullRequestAnswer["createdBy"]>) =>
      toFact({ ...pr, createdBy: { ...pr.createdBy, ...createdBy } }, undefined, ME, []);
    expect(by({ descriptor: "aad.abc" }).personKey).toBe("aad.abc");
    expect(
      by({
        descriptor: undefined,
        _links: { avatar: { href: "https://x/_apis/GraphProfile/MemberAvatars/aad.xyz" } },
      }).personKey,
    ).toBe("aad.xyz");
    expect(by({ descriptor: undefined, _links: undefined })).not.toHaveProperty("personKey");
  });

  it("keeps the author's uniqueName and the people reviewers, with vote and required (018 T007)", () => {
    const pr = prByBranch("scrum", "24-ci-fail");
    const f = toFact(
      {
        ...pr,
        createdBy: { ...pr.createdBy, uniqueName: "user-1@example.test" },
        reviewers: [
          {
            id: "u2",
            displayName: "User 2",
            uniqueName: "user-2@example.test",
            descriptor: "aad.two",
            vote: 10,
            isRequired: true,
          },
          { id: "g1", displayName: "[Project]\\Group 1", vote: 0, isContainer: true },
          { id: "u3", displayName: "User 3", vote: -5 },
        ],
      },
      undefined,
      ME,
      [],
    );
    expect(f.authorUniqueName).toBe("user-1@example.test");
    expect(f.reviewers).toEqual([
      {
        id: "u2",
        displayName: "User 2",
        uniqueName: "user-2@example.test",
        personKey: "aad.two",
        vote: 10,
        isRequired: true,
      },
      { id: "u3", displayName: "User 3", vote: -5, isRequired: false },
    ]);
    const bare = toFact(
      { ...pr, createdBy: { id: "x", displayName: "User 9" } },
      undefined,
      ME,
      [],
    );
    expect(bare).not.toHaveProperty("authorUniqueName");
  });

  it("keeps the source head of the last merge for 007's delete (FR-006)", () => {
    const pr = {
      ...prByBranch("scrum", "24-merged-kept"),
      lastMergeSourceCommit: { commitId: "abc123" },
    };
    expect(toFact(pr, undefined, ME, []).sourceCommit).toBe("abc123");
    const { lastMergeSourceCommit: _, ...bare } = pr;
    expect(toFact(bare, undefined, ME, []).sourceCommit).toBeUndefined();
  });

  it("a draft has no publication date", () => {
    const pr = prByBranch("scrum", "24-draft");
    expect(toFact(pr, details(pr), ME, []).publishedAt).toBeUndefined();
  });

  it("someone else's PR waiting for my review is not mine", () => {
    const pr = prByBranch("scrum", "24-review-required");
    const f = toFact(pr, details(pr), ME, []);
    expect([f.mine, f.author]).toEqual([false, "User 2"]);
  });

  it("a completed PR has its closing date", () => {
    const pr = prByBranch("scrum", "24-merged-kept");
    expect(toFact(pr, details(pr), ME, []).closedAt).toBe(pr.closedDate);
  });

  it("published from a draft: the last IsDraftUpdate thread's date", () => {
    const pr = prByBranch("scrum", "24-ci-pass");
    const threads = [
      {
        id: 1,
        publishedDate: "2026-11-15T12:00:00Z",
        properties: { CodeReviewThreadType: { $value: "IsDraftUpdate" } },
        comments: [{ commentType: "system" }],
      },
    ];
    expect(toFact(pr, { evaluations: [], threads }, ME, []).publishedAt).toBe(
      "2026-11-15T12:00:00Z",
    );
  });

  it("unresolved comments: text threads active or pending", () => {
    const pr = prByBranch("scrum", "24-ci-pass");
    const t = (id: number, status: string, commentType = "text") => ({
      id,
      status,
      comments: [{ commentType }],
    });
    const f = toFact(
      pr,
      {
        evaluations: [],
        threads: [t(1, "active"), t(2, "pending"), t(3, "fixed"), t(4, "active", "system")],
      },
      ME,
      [],
    );
    expect(f.unresolvedComments).toBe(2);
  });

  it("details not read: CI unknown, nothing blocks false, 0 comments", () => {
    const pr = prByBranch("scrum", "24-ship");
    const f = toFact(pr, undefined, ME, []);
    expect([f.ci, f.nothingBlocks, f.unresolvedComments]).toEqual(["unknown", false, 0]);
  });
});

describe("countUnresolvedThreads (018 FR-009)", () => {
  const t = (status: string, first: { commentType?: string; isDeleted?: boolean } | undefined) => ({
    id: 1,
    status,
    comments: first ? [first, { commentType: "text" }] : [],
  });
  it("counts text threads that are active or pending by their first comment", () => {
    expect(
      countUnresolvedThreads([
        t("active", { commentType: "text" }),
        t("pending", { commentType: "text" }),
        t("fixed", { commentType: "text" }),
        t("closed", { commentType: "text" }),
        t("active", { commentType: "system" }),
        t("active", { commentType: "text", isDeleted: true }),
        t("active", undefined),
      ]),
    ).toBe(2);
  });
});

describe("fingerprint (research R6)", () => {
  const base = prByBranch("scrum", "24-ci-pass");
  it("changes with what can change a status, not with the title", () => {
    const f = fingerprint(base);
    expect(fingerprint({ ...base, title: "other" })).toBe(f);
    for (const changed of [
      { ...base, isDraft: true },
      { ...base, status: "completed" as const },
      { ...base, mergeStatus: "conflicts" },
      { ...base, lastMergeSourceCommit: { commitId: "new" } },
      { ...base, autoCompleteSetBy: { id: "me" } },
      { ...base, reviewers: [{ id: "u2", displayName: "User 2", vote: 10 }] },
    ])
      expect(fingerprint(changed)).not.toBe(f);
  });
});

describe("policyInputsOf", () => {
  const base = prByBranch("scrum", "24-ci-pass");
  it("takes commits, draft, merge status, reviewers and the auto-complete setter from the PR", () => {
    const pr = {
      ...base,
      isDraft: true,
      mergeStatus: "conflicts",
      lastMergeSourceCommit: { commitId: "s1" },
      lastMergeTargetCommit: { commitId: "t1" },
      autoCompleteSetBy: { id: "me" },
      reviewers: [{ id: "u2", displayName: "User 2", vote: 10, isRequired: true }],
    };
    expect(policyInputsOf(pr)).toEqual({
      sourceCommit: "s1",
      targetCommit: "t1",
      isDraft: true,
      mergeStatus: "conflicts",
      autoCompleteBy: "me",
      reviewers: [{ id: "u2", vote: 10, isRequired: true }],
    });
  });
  it("adds the unresolved count and links only when given", () => {
    expect(policyInputsOf(base)).not.toHaveProperty("unresolvedThreads");
    expect(policyInputsOf(base, { unresolvedThreads: 0, workItemIds: [1] })).toMatchObject({
      unresolvedThreads: 0,
      workItemIds: [1],
    });
  });
  it("the fingerprint ignores the target commit, count and links the key follows", () => {
    const moved = { ...base, lastMergeTargetCommit: { commitId: "other" } };
    expect(fingerprint(moved)).toBe(fingerprint(base));
    expect(policyKey(policyInputsOf(moved))).not.toBe(policyKey(policyInputsOf(base)));
  });
});

describe("linkedPullRequests (cards → PR keys and items)", () => {
  it("Agile: #16's pull requests !1 and !3, #12's !2; task rows' links count for their card", () => {
    const linked = linkedPullRequests(
      listOf("agile").groups.flatMap((g) => [...g.cards.open, ...g.cards.closed]),
    );
    const repo = "affcfc60-188a-4dd8-8b10-03927fd354e5";
    expect(linked.get(`${repo}/1`)).toEqual({ repoId: repo, id: 1, workItemIds: [16] });
    expect(linked.get(`${repo}/2`)?.workItemIds).toEqual([12]);
  });
});
