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
import type { PullRequestReviewer } from "../sidebar/inputs";
import { buildPullRequestCard, cardReviewers, cardVote, formatAge } from "./pullRequestCard";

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

  it("a merged PR is faded and has no age", () => {
    const pr = pullRequest({ status: "completed", closedAt: "2026-11-15T17:00:00Z" });
    const m = buildPullRequestCard({ ...base, pr, role: "mine" });
    expect(m).toMatchObject({
      merged: true,
      faded: true,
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
      faded: true,
    });
  });

  it("reviewed: faded, my vote, and my ring when the facts do not list me", () => {
    const pr = pullRequest({ mine: false, author: "User 2", reviewers: [reviewer("x", 10, true)] });
    const m = buildPullRequestCard({ ...base, pr, role: "reviewed", myVote: -5 });
    expect(m).toMatchObject({ role: "reviewed", faded: true, myVote: "wait" });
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
