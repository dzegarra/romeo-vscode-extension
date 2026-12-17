import { describe, expect, it } from "vitest";
import { ME } from "../../../test/support/myWorkFixtures";
import {
  PR_SLUGS,
  recordedAnswers,
  recordedEvaluations,
  recordedThreads,
} from "../../../test/support/pullRequestFixtures";
import { toFact } from "../pullRequests/facts";
import { pullRequest } from "../sidebar/testing/facts";
import { known, type PullRequestReviewer } from "../sidebar/inputs";
import {
  buildPullRequestCard,
  cardReviewers,
  cardVote,
  formatAge,
  isOtherRepository,
  prHereKind,
} from "./pullRequestCard";

const NOW = Date.parse("2026-11-15T20:00:00Z");
const reviewer = (
  id: string,
  vote: number,
  isRequired = false,
  displayName = `User ${id}`,
): PullRequestReviewer => ({ id, displayName, vote, isRequired });

describe("cardVote and formatAge", () => {
  it("maps the votes of Azure DevOps to the rings", () => {
    expect([10, 5, 0, -5, -10].map(cardVote)).toEqual([
      "approved",
      "suggestions",
      "none",
      "wait",
      "rejected",
    ]);
  });

  it("says the age as min, h, or d and h", () => {
    expect([25 * 60_000, 5 * 3_600_000, 26 * 3_600_000, -5].map(formatAge)).toEqual([
      "25 min",
      "5 h",
      "1 d 2 h",
      "0 min",
    ]);
  });
});

describe("cardReviewers (018 FR-005)", () => {
  it("puts the required first, marks the user, and the tip says the vote then the role", () => {
    const rows = cardReviewers(
      [reviewer("u4", -10), reviewer("u3", 10, true), reviewer("me", 0, true)],
      "me",
    );
    expect(rows.map((r) => [r.name, r.vote, r.required, r.you])).toEqual([
      ["User u3", "approved", true, false],
      ["You", "none", true, true],
      ["User u4", "rejected", false, false],
    ]);
    expect(rows[0]!.tip).toBe("User u3 approved · required");
    expect(rows[2]!.tip).toBe("User u4 rejected · optional");
    expect(rows[1]!.tip).toBe("You have not voted · required");
  });

  it("required approved, optional waiting: two reviewers, the required one first", () => {
    const rows = cardReviewers([reviewer("a", -5), reviewer("b", 10, true)], "me");
    expect(rows.map((r) => [r.required, r.vote])).toEqual([
      [true, "approved"],
      [false, "wait"],
    ]);
  });

  it("carries the photo key", () => {
    const [row] = cardReviewers([{ ...reviewer("a", 10), personKey: "aad.abc" }], "me");
    expect(row!.person).toBe("aad.abc");
  });
});

describe("buildPullRequestCard", () => {
  const base = { meId: "me", now: NOW };

  it("mine: age since published, my reviewers, unresolved comments, six stations, no author", () => {
    const pr = pullRequest({
      reviewers: [reviewer("a", 0), reviewer("b", 10, true)],
      unresolvedComments: 2,
      workItemIds: [24, 25],
      publishedAt: "2026-11-14T18:00:00Z",
    });
    const m = buildPullRequestCard({ ...base, pr, role: "mine" });
    expect(m).toMatchObject({
      key: pr.key,
      role: "mine",
      id: pr.id,
      workItem: 24,
      workItems: [24, 25],
      chip: "ready",
      tone: "amber",
      age: "1 d 2 h",
      unresolvedComments: 2,
      draft: false,
      merged: false,
    });
    expect(m.stations).toHaveLength(6);
    expect(m.reviewers.map((r) => r.vote)).toEqual(["approved", "none"]);
    expect(m).not.toHaveProperty("author");
  });

  it("no unresolved comments: the field is absent (silent)", () => {
    const m = buildPullRequestCard({ ...base, pr: pullRequest(), role: "mine" });
    expect(m).not.toHaveProperty("unresolvedComments");
  });

  it("a merged PR has the completed frame, no fading and no age", () => {
    const pr = pullRequest({ status: "completed", closedAt: "2026-11-15T17:00:00Z" });
    const m = buildPullRequestCard({ ...base, pr, role: "mine" });
    expect(m).toMatchObject({
      merged: true,
      completed: true,
      chip: "completed",
    });
    expect(m).not.toHaveProperty("age");
    expect(m.stations.at(-1)!.state).toBe("passed");
  });

  it("a draft is neutral with the pull request station in flight", () => {
    const m = buildPullRequestCard({ ...base, pr: pullRequest({ isDraft: true }), role: "mine" });
    expect(m).toMatchObject({ draft: true, chip: "draft", tone: "neutral" });
    expect(m.stations[1]).toMatchObject({ id: "pullRequest", state: "inFlight", lead: "draft" });
  });

  it("review: author, required, no age, someone else's move", () => {
    const pr = pullRequest({
      mine: false,
      author: "User 2",
      personKey: "aad.u2",
      reviewers: [reviewer("me", 0, true)],
    });
    const m = buildPullRequestCard({ ...base, pr, role: "review", required: true });
    expect(m).toMatchObject({
      role: "review",
      required: true,
      author: { name: "User 2", person: "aad.u2" },
    });
    expect(m).not.toHaveProperty("age");
    expect(m.reviewers[0]).toMatchObject({ you: true, name: "You" });
    expect(buildPullRequestCard({ ...base, pr, role: "review", required: false }).required).toBe(
      false,
    );
  });

  it("review: required is amber, optional is blue, merged fades", () => {
    const pr = pullRequest({ mine: false, author: "User 2" });
    const tone = (required: boolean) =>
      buildPullRequestCard({ ...base, pr, role: "review", required }).tone;
    expect([tone(true), tone(false)]).toEqual(["amber", "blue"]);
    const merged = pullRequest({ mine: false, status: "completed" });
    expect(
      buildPullRequestCard({ ...base, pr: merged, role: "review", required: false }),
    ).toMatchObject({
      tone: "blue",
      completed: true,
    });
  });

  it("reviewed: not faded, my vote, and my ring when the facts do not list me", () => {
    const pr = pullRequest({ mine: false, author: "User 2", reviewers: [reviewer("x", 10, true)] });
    const m = buildPullRequestCard({ ...base, pr, role: "reviewed", myVote: -5 });
    expect(m).toMatchObject({ role: "reviewed", myVote: "wait" });
    expect(m.reviewers.map((r) => [r.name, r.vote])).toEqual([
      ["User x", "approved"],
      ["You", "wait"],
    ]);
    expect(m.reviewers[1]!.tip).toBe("You wait for the author · optional");
  });
});

describe("the recorded pull requests of the five projects build a card in each role", () => {
  it.each(PR_SLUGS)("%s", (slug) => {
    for (const answer of recordedAnswers(slug)) {
      const pr = toFact(
        answer,
        {
          evaluations: recordedEvaluations(slug, answer.pullRequestId),
          threads: recordedThreads(slug, answer.pullRequestId),
        },
        ME,
        [],
      );
      for (const role of ["mine", "review", "reviewed"] as const) {
        const m = buildPullRequestCard({
          pr,
          role,
          meId: ME,
          now: NOW,
          required: true,
          myVote: 10,
        });
        expect(m.stations).toHaveLength(6);
        expect(m.id).toBe(pr.id);
        const required = m.reviewers.map((r) => r.required);
        expect(required).toEqual([...required].sort((a, b) => Number(b) - Number(a)));
        expect(m.merged).toBe(answer.status === "completed");
        if (m.unresolvedComments !== undefined) {
          expect(m.unresolvedComments).toBe(pr.unresolvedComments);
        }
      }
    }
  });
});

describe("prHereKind (019b FR-005)", () => {
  const pr = { repoId: "repo-a", sourceBranch: "feature/pay" };
  const facts = (current: unknown, worktrees: unknown[] = []) =>
    ({
      current: known(current, "2026-11-15T09:00:00Z"),
      worktrees: known(worktrees, "2026-11-15T09:00:00Z"),
    }) as Parameters<typeof prHereKind>[1];

  it("current when this window's branch is the PR's, whatever the ref prefix or case of the repository", () => {
    expect(prHereKind(pr, facts({ repoId: "repo-a", branch: "feature/pay" }))).toBe("current");
    expect(prHereKind(pr, facts({ repoId: "REPO-A", branch: "refs/heads/feature/pay" }))).toBe(
      "current",
    );
    expect(
      prHereKind(
        { ...pr, sourceBranch: "refs/heads/feature/pay" },
        facts({ repoId: "repo-a", branch: "feature/pay" }),
      ),
    ).toBe("current");
  });

  it("worktree when another worktree has it; current wins over worktree", () => {
    const wt = { repoId: "repo-a", branch: "feature/pay", path: "/w" };
    expect(prHereKind(pr, facts({ repoId: "repo-a", branch: "main" }, [wt]))).toBe("worktree");
    expect(prHereKind(pr, facts(null, [wt]))).toBe("worktree");
    expect(prHereKind(pr, facts({ repoId: "repo-a", branch: "feature/pay" }, [wt]))).toBe(
      "current",
    );
  });

  it("none for the same branch in another repository, another branch, or git not read", () => {
    expect(prHereKind(pr, facts({ repoId: "repo-b", branch: "feature/pay" }))).toBeUndefined();
    expect(
      prHereKind(pr, facts(null, [{ repoId: "repo-b", branch: "feature/pay", path: "/w" }])),
    ).toBeUndefined();
    expect(prHereKind(pr, facts({ repoId: "repo-a", branch: "feature/pay-2" }))).toBeUndefined();
    const unread = { status: "unknown" } as unknown as Parameters<typeof prHereKind>[1]["current"];
    expect(prHereKind(pr, { current: unread, worktrees: unread as never })).toBeUndefined();
  });
});

describe("021 FR-006, FR-007: repository, size, tests, coverage, failure, openedAt", () => {
  const base = { meId: "me", now: NOW };

  it("repo only when the PR is in another repository than the open one (case-insensitive)", () => {
    const pr = pullRequest({ repoId: "Repo-B", repoName: "other-repo" });
    expect(buildPullRequestCard({ ...base, pr, role: "mine", localRepoId: "repo-a" }).repo).toBe(
      "other-repo",
    );
    for (const localRepoId of ["repo-b", undefined])
      expect(buildPullRequestCard({ ...base, pr, role: "mine", localRepoId })).not.toHaveProperty(
        "repo",
      );
    expect(isOtherRepository("A", "a")).toBe(false);
    expect(isOtherRepository("A", undefined)).toBe(false);
  });

  it("carries size, tests, coverage and failure of the fact; absent when the fact has none", () => {
    const pr = pullRequest({
      size: { files: 99, capped: true },
      tests: { passed: 8, failed: 2, total: 10 },
      coverage: { pct: 61.5 },
      failure: { text: "Failed: adds", tip: "boom" },
    });
    expect(buildPullRequestCard({ ...base, pr, role: "review" })).toMatchObject({
      size: { files: 99, capped: true },
      tests: { passed: 8, failed: 2, total: 10 },
      coverage: { pct: 61.5 },
      failure: { text: "Failed: adds", tip: "boom" },
    });
    const bare = buildPullRequestCard({ ...base, pr: pullRequest(), role: "mine" });
    for (const k of ["size", "tests", "coverage", "failure"]) expect(bare).not.toHaveProperty(k);
  });

  it("openedAt is the publication date of an active PR only", () => {
    const active = pullRequest({ publishedAt: "2026-11-14T18:00:00Z" });
    expect(buildPullRequestCard({ ...base, pr: active, role: "review" }).openedAt).toBe(
      "2026-11-14T18:00:00Z",
    );
    const merged = pullRequest({ status: "completed", publishedAt: "2026-11-14T18:00:00Z" });
    expect(buildPullRequestCard({ ...base, pr: merged, role: "mine" })).not.toHaveProperty(
      "openedAt",
    );
    expect(
      buildPullRequestCard({ ...base, pr: pullRequest({ publishedAt: "x" }), role: "mine" }),
    ).not.toHaveProperty("openedAt");
  });
});

describe("021 FR-007: coverage level by the user's thresholds", () => {
  const base = { meId: "me", now: NOW };
  const input = (thresholds?: { minimum?: number; target?: number; excellent?: number }) =>
    ({
      ...base,
      pr: pullRequest({ coverage: { pct: 70 } }),
      role: "mine",
      ...(thresholds ? { coverageThresholds: thresholds } : {}),
    }) as const;

  it("no thresholds: neutral; with them: the level", () => {
    expect(buildPullRequestCard(input()).coverage).toEqual({ pct: 70, level: "neutral" });
    expect(buildPullRequestCard(input({ minimum: 60, target: 80 })).coverage?.level).toBe("fair");
    expect(buildPullRequestCard(input({ minimum: 75 })).coverage?.level).toBe("low");
  });
});

describe("025 FR-006: warnings, cautions and the reviewer note", () => {
  const base = { meId: "me", now: NOW };
  const warnings = [
    {
      rule: "minDescriptionLength" as const,
      text: "Add a description",
      severity: "warning" as const,
      concern: "pr" as const,
    },
  ];
  const limits = { maxOpenDays: 0, maxFilesChanged: 30, workingDays: ["monday", "tuesday"] };

  it("mine carries the warnings of the fact; the others its reviewer note instead", () => {
    const pr = pullRequest({
      rules: {
        warnings,
        reviewerNote: [{ rule: "minDescriptionLength" as const, text: "No description" }],
      },
    });
    expect(buildPullRequestCard({ ...base, pr, role: "mine" })).toMatchObject({ warnings });
    expect(buildPullRequestCard({ ...base, pr, role: "mine" })).not.toHaveProperty("reviewerNote");
    const other = buildPullRequestCard({ ...base, pr, role: "review" });
    expect(other.reviewerNote).toEqual(["No description"]);
    expect(other).not.toHaveProperty("warnings");
  });

  it("no rules on the fact: no field", () => {
    const m = buildPullRequestCard({ ...base, pr: pullRequest(), role: "mine" });
    for (const k of ["warnings", "cautions", "reviewerNote", "snoozed"])
      expect(m).not.toHaveProperty(k);
  });

  it("054: the snoozed lines of the fact become the chip's, with their end", () => {
    const pr = pullRequest({
      rules: {
        warnings: [],
        snoozed: [
          { rule: "minDescriptionLength", text: "Add a description", end: NOW + 3_600_000 },
        ],
      },
    });
    const m = buildPullRequestCard({ ...base, pr, role: "mine", locale: "en-GB" });
    expect(m.snoozed).toEqual([
      { message: "Add a description", until: expect.stringMatching(/^until /) },
    ]);
    expect(m).not.toHaveProperty("warnings");
  });

  it("the size caution shows on any role, never without limits", () => {
    const pr = pullRequest({ size: { files: 40, capped: false } });
    for (const role of ["mine", "review", "reviewed"] as const)
      expect(buildPullRequestCard({ ...base, pr, role, cautions: limits }).cautions).toEqual([
        { kind: "size", text: "40 files · team rule: keep PRs small, at most 30" },
      ]);
    expect(buildPullRequestCard({ ...base, pr, role: "mine" })).not.toHaveProperty("cautions");
  });
});
